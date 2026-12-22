"""Structured Chinese evidence builder for all 6 chapters (replaces raw messy process_snapshot dumps).

Key guarantees:
- Normalizes SQLite naive UTC datetimes via as_utc() and formats human-readable Beijing time (UTC+8).
- Never passes raw 13-digit millisecond epoch integers or internal English variable names as evidence labels.
- Merges authoritative server-side ai_audit_logs invocation stats and server meditation seal evidence.
- Strictly separates meditation sealed original answers from later submission reflections.
- Cleans chapter-specific noise:
  * Ch1: resolves country IDs to Chinese names, isolates meditation original answer vs reflection, attaches extracted report text.
  * Ch2: maps 7 clue card IDs and 5 role indices to Chinese names, attaches extracted PPT/audio summaries.
  * Ch3: presents mindmap structure tree (XMind/MM) and extracted document text alongside reflection.
  * Ch4: presents site/standards/survey/prescription cleanly with extracted report text and server reading summary.
  * Ch5: ONLY feeds sealed valid `submission` evidence (drops stale top-level drafts & isolated links),
         and independently recalculates Table 13 YoY base values against authoritative real-data.js with 0.5% tolerance.
  * Ch6: strips huge static `materialSnapshot` full text, maps selected four-color card IDs to concise titles,
         presents meditation original answer, four-color notes, citations, hearings, verdicts, and solemn soul statement.
"""
from __future__ import annotations

import json
import math
import re
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.config import ROOT_DIR
from backend.file_extractor import wrap_untrusted_attachment_text
from backend.models import AiAuditLog, ChapterProgress

BEIJING_TZ = timezone(timedelta(hours=8))

# Chapter 2 authoritative case card & role dictionaries (mirrors platform-v2/ch2-shouwang.js)
CH2_ROLES = {
    "0": "机动车驾驶员",
    "1": "电动车骑乘者",
    "2": "行人",
    "3": "道路环境",
    "4": "调查者",
}
CH2_DECISION_LABELS = {
    "fact": "可核事实",
    "verify": "待核线索",
    "exclude": "排除材料",
}
CH2_CARDS = {
    "P1": {"title": "事故经过（警方通报）", "ref": "可核事实"},
    "P2": {"title": "伤亡与调查边界（警方通报）", "ref": "可核事实"},
    "W1": {"title": "一眼所见，是否全貌（目击者模拟陈述）", "ref": "待核线索"},
    "W2": {"title": "网传图片（标注与新闻事件无关）", "ref": "排除材料"},
    "A1": {"title": "赶时间的猜测（当事人待核假设）", "ref": "待核线索"},
    "A2": {"title": "弱势参与者的空白（头盔与轨迹待核）", "ref": "待核线索"},
    "E1": {"title": "早高峰道路（环境资料）", "ref": "可核事实"},
}

CH1_PREDICTION_LABELS = {
    "europe": "欧洲（北欧 / 西欧）",
    "americas": "美洲（北美 / 拉美）",
    "apac": "亚太（东亚 / 大洋洲）",
    "africa": "非洲（北非 / 撒哈拉以南）",
    "asia": "亚太（亚洲）",
    "oceania": "亚太（大洋洲）",
}

CH1_TREND_DIR_LABELS = {
    "down": "整体下降",
    "rebound": "先降后反弹",
    "up": "波动上升",
    "flat": "高位/平台波动",
}

CH1_METRIC_LABELS = {
    "pop100k": "每十万人口死亡率（人 / 10万人）",
    "pop": "每十万人口死亡率（人 / 10万人）",
    "veh10k": "每万辆机动车死亡率（人 / 万辆车）",
    "veh": "每万辆机动车死亡率（人 / 万辆车）",
    "vehicles": "每万辆机动车死亡率（人 / 万辆车）",
    "vkt100m": "每亿车公里死亡率（人 / 亿车公里）",
    "vkm": "每亿车公里死亡率（人 / 亿车公里）",
    "dist": "里程率 / 十年变化",
}

CH5_METRIC_LABELS = {
    "accidents": ("事故次数", "起"),
    "deaths": ("死亡人数", "人"),
    "injuries": ("受伤人数", "人"),
    "loss": ("直接财产损失", "元"),
}

CH5_ANGLE_LABELS = {
    "consequence": "按单起事故致死严重程度（单起死亡人数）",
    "frequency": "按事故发生频数（全年事故起数）",
    "severity": "按单起事故致死严重程度（单起死亡人数）",
    "deaths": "按死亡人数规模",
    "loss": "按直接财产损失",
}

CH5_CLUE_LABELS = {
    "collision": "案情一·频数与致死背离",
    "fall": "案情二·初查与认定为何差5起",
    "road": "案情三·消失的36起去哪了",
    "transport": "案情四·无隔离与重点人车画像",
}

# Authoritative fallback aligned 100% with platform-v2/ch6-shenhuan-data.js
CH6_PACKET_LABELS = {
    "red": "朱砂卷（事故数据碎片）",
    "blue": "青黛卷（匝道线形设计碎片）",
    "green": "松绿卷（交通标志改善方案碎片）",
    "yellow": "赭金卷（标线与被动安全设施方案碎片）",
}


def as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def iso_utc(dt: Optional[datetime]) -> Optional[str]:
    u = as_utc(dt)
    return u.isoformat() if u is not None else None


def format_beijing_time(value: Any) -> Optional[str]:
    """Convert datetime, ISO string, or epoch seconds/milliseconds to Beijing time YYYY-MM-DD HH:MM:SS."""
    if value is None or value == "":
        return None
    dt: Optional[datetime] = None
    if isinstance(value, datetime):
        dt = as_utc(value)
    elif isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
        ts = float(value)
        if ts > 1e11:  # milliseconds
            ts = ts / 1000.0
        if 946684800 <= ts <= 4102444800:  # 2000..2100
            dt = datetime.fromtimestamp(ts, tz=timezone.utc)
    elif isinstance(value, str):
        s = value.strip()
        if re.fullmatch(r"\d{13}", s):
            dt = datetime.fromtimestamp(int(s) / 1000.0, tz=timezone.utc)
        elif re.fullmatch(r"\d{10}", s):
            dt = datetime.fromtimestamp(int(s), tz=timezone.utc)
        else:
            try:
                parsed = datetime.fromisoformat(s.replace("Z", "+00:00"))
                dt = as_utc(parsed)
            except ValueError:
                return None
    if dt is None:
        return None
    return dt.astimezone(BEIJING_TZ).strftime("%Y-%m-%d %H:%M:%S")


@lru_cache(maxsize=1)
def _load_ch1_country_names() -> Dict[str, str]:
    """Extract {country_id: '中文名（English）'} from ch1-country-archives-data.js (real fields: id + label + englishNames)."""
    path = ROOT_DIR / "platform-v2" / "ch1-country-archives-data.js"
    if not path.is_file():
        return {}
    try:
        text = path.read_text(encoding="utf-8")
        mapping: Dict[str, str] = {}
        # Fast exact JSON slice of the top-level "countries":[...] array (avoids parsing 4.5MB entries)
        marker = '"countries":['
        start = text.find(marker)
        if start != -1:
            arr_start = start + len('"countries":')
            end = text.find('],"entries":', arr_start)
            if end != -1:
                countries_list = json.loads(text[arr_start : end + 1])
                for item in countries_list:
                    if not isinstance(item, dict):
                        continue
                    cid = str(item.get("id") or "").strip().lower()
                    label = str(item.get("label") or item.get("name") or "").strip()
                    en_list = item.get("englishNames")
                    en = str(en_list[0]).strip() if isinstance(en_list, list) and en_list else ""
                    if cid and label:
                        mapping[cid] = f"{label}（{en}）" if en else label
        if mapping:
            return mapping
        # Regex fallback for id + label
        for m in re.finditer(
            r'"id"\s*:\s*"([a-z0-9_-]{2,20})"\s*,\s*"label"\s*:\s*"([^"]{1,40})"',
            text,
        ):
            cid, zh = m.group(1).lower(), m.group(2)
            if cid not in mapping:
                mapping[cid] = zh
        return mapping
    except Exception:
        return {}


@lru_cache(maxsize=1)
def _load_ch5_real_meta() -> Dict[str, Any]:
    """Load authoritative Ch5 21-table titles & Table 13 YoY base reference from real-data.js."""
    path = ROOT_DIR / "platform-v2" / "ch5-jianwang" / "real-data.js"
    if not path.is_file():
        return {"tables": {}, "yoy": []}
    try:
        text = path.read_text(encoding="utf-8")
        raw = text.split("window.JW5Real=", 1)[1].strip().rstrip(";")
        data = json.loads(raw)
        tables = {
            str(t.get("id", "")).zfill(2): {
                "title": str(t.get("title") or ""),
                "coverage": str(t.get("coverage") or ""),
                "scope": str(t.get("scope") or ""),
                "filename": str(t.get("filename") or ""),
            }
            for t in (data.get("tables") or [])
            if isinstance(t, dict) and t.get("id")
        }
        return {"tables": tables, "yoy": data.get("yoy") or []}
    except Exception:
        return {"tables": {}, "yoy": []}


@lru_cache(maxsize=1)
def _load_ch6_pack() -> Dict[str, Any]:
    """Parse authoritative Ch6 teaching package directly from platform-v2/ch6-shenhuan-data.js."""
    path = ROOT_DIR / "platform-v2" / "ch6-shenhuan-data.js"
    if not path.is_file():
        return {}
    try:
        text = path.read_text(encoding="utf-8")
        marker = "global.DAOAN_CH6_DATA="
        idx = text.find(marker)
        if idx == -1:
            return {}
        raw = text[idx + len(marker) :].strip()
        end_idx = raw.rfind("};")
        if end_idx != -1:
            raw = raw[: end_idx + 1]
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


@lru_cache(maxsize=1)
def _load_ch6_card_meta() -> Dict[str, Dict[str, str]]:
    pack = _load_ch6_pack()
    out: Dict[str, Dict[str, str]] = {}
    for pkt in (pack.get("packets") or []):
        if not isinstance(pkt, dict):
            continue
        for c in (pkt.get("cards") or []):
            if not isinstance(c, dict) or not c.get("id"):
                continue
            out[str(c["id"])] = {
                "title": str(c.get("title") or "").strip(),
                "source": str(c.get("source") or "").strip(),
                "ramp": str(c.get("ramp") or "").strip(),
                "missing": str(c.get("missing") or "").strip(),
            }
    return out


@lru_cache(maxsize=1)
def _load_ch6_packet_labels() -> Dict[str, str]:
    pack = _load_ch6_pack()
    labels = dict(CH6_PACKET_LABELS)
    for pkt in (pack.get("packets") or []):
        if isinstance(pkt, dict) and pkt.get("id"):
            pid = str(pkt["id"])
            name = str(pkt.get("name") or "").strip()
            lbl = str(pkt.get("label") or "").strip()
            if name and lbl:
                labels[pid] = f"{name}（{lbl}）"
            elif name or lbl:
                labels[pid] = name or lbl
    return labels


@lru_cache(maxsize=1)
def _load_ch6_color_card_ids() -> Dict[str, List[str]]:
    pack = _load_ch6_pack()
    out: Dict[str, List[str]] = {}
    for pkt in (pack.get("packets") or []):
        if not isinstance(pkt, dict) or not pkt.get("id"):
            continue
        pid = str(pkt["id"]).strip()
        cids: List[str] = []
        for c in (pkt.get("cards") or []):
            if isinstance(c, dict) and c.get("id"):
                cid = str(c["id"]).strip()
                if cid and cid not in cids:
                    cids.append(cid)
        out[pid] = cids
    return out


def clear_evidence_data_caches() -> None:
    """Clear LRU caches for reference evidence data loaders (useful for isolated layout tests)."""
    for fn in (
        _load_ch1_country_names,
        _load_ch5_real_meta,
        _load_ch6_pack,
        _load_ch6_card_meta,
        _load_ch6_color_card_ids,
        _load_ch6_packet_labels,
        _load_ch6_questions,
        _load_ch6_measures,
        _load_ch6_audit_elements,
        _load_ch6_bands,
    ):
        fn.cache_clear()


def check_evidence_reference_data() -> Dict[str, Any]:
    """Verify Ch1/Ch5/Ch6 authoritative evidence reference datasets are loaded and non-empty."""
    ch1_countries = len(_load_ch1_country_names())
    ch5_meta = _load_ch5_real_meta()
    ch5_yoy = len(ch5_meta.get("yoy") or [])
    ch5_tables = len(ch5_meta.get("tables") or {})
    ch6_cards = len(_load_ch6_card_meta())
    ch6_questions = len(_load_ch6_questions())
    ok = (
        ch1_countries >= 43
        and ch5_yoy >= 4
        and ch6_cards >= 8
        and ch6_questions >= 14
    )
    return {
        "ok": ok,
        "ch1Countries": ch1_countries,
        "ch5Yoy": ch5_yoy,
        "ch5Tables": ch5_tables,
        "ch6Cards": ch6_cards,
        "ch6Questions": ch6_questions,
    }


@lru_cache(maxsize=1)
def _load_ch6_questions() -> Dict[str, Dict[str, str]]:
    pack = _load_ch6_pack()
    out: Dict[str, Dict[str, str]] = {}
    for chain in (pack.get("questionChains") or []):
        if not isinstance(chain, dict):
            continue
        layer = str(chain.get("title") or "").strip()
        for q in (chain.get("questions") or []):
            if not isinstance(q, dict) or not q.get("id"):
                continue
            out[str(q["id"])] = {
                "layer": layer,
                "text": str(q.get("text") or "").strip(),
                "source": str(q.get("source") or "").strip(),
            }
    return out


@lru_cache(maxsize=1)
def _load_ch6_measures() -> Dict[str, str]:
    pack = _load_ch6_pack()
    return {
        str(m["id"]): str(m.get("title") or m["id"]).strip()
        for m in (pack.get("measures") or [])
        if isinstance(m, dict) and m.get("id")
    }


@lru_cache(maxsize=1)
def _load_ch6_audit_elements() -> Dict[str, str]:
    pack = _load_ch6_pack()
    return {
        str(a["id"]): str(a.get("title") or a["id"]).strip()
        for a in (pack.get("auditElements") or [])
        if isinstance(a, dict) and a.get("id")
    }


@lru_cache(maxsize=1)
def _load_ch6_bands() -> Dict[str, str]:
    pack = _load_ch6_pack()
    out: Dict[str, str] = {}
    for b in (pack.get("bands") or []):
        if isinstance(b, list) and len(b) >= 2:
            code = str(b[0]).strip()
            lbl = str(b[1]).strip()
            sub = str(b[2]).strip() if len(b) >= 3 else ""
            out[code] = f"{code}档·{lbl}（{sub}）" if sub else f"{code}档·{lbl}"
    if not out:
        out = {
            "A": "A档·立即实施（通过）",
            "B": "B档·同步实施（通过）",
            "C": "C档·后期实施（有条件通过）",
            "D": "D档·暂缓 / 否决（须说明理由）",
        }
    return out


def verify_ch5_yoy(student_yoy: Any) -> Dict[str, Any]:
    """Independently verify student's Ch5 Table 13 YoY reverse calculation against authoritative data & 0.5% rule."""
    meta = _load_ch5_real_meta()
    ref_list = meta.get("yoy") or []
    student_map = student_yoy if isinstance(student_yoy, dict) else {}
    details: List[Dict[str, Any]] = []
    passed_count = 0
    for ref in ref_list:
        metric = str(ref.get("metric") or "")
        current = float(ref.get("current") or 0)
        rate = float(ref.get("rate") or 0)
        denom = 1.0 + rate / 100.0
        expected = current / denom if abs(denom) > 1e-12 else 0.0
        label, unit = CH5_METRIC_LABELS.get(metric, (metric, ""))

        entry = student_map.get(metric)
        raw_val = entry.get("value") if isinstance(entry, dict) else entry
        val_str = str(raw_val).strip() if raw_val is not None else ""
        server_ok = False
        rel_err_pct: Optional[float] = None
        if val_str:
            try:
                num = float(val_str)
                if math.isfinite(num) and expected > 0:
                    rel_err = abs(num - expected) / expected
                    rel_err_pct = round(rel_err * 100.0, 3)
                    server_ok = rel_err <= 0.005 + 1e-12
            except ValueError:
                server_ok = False
        if server_ok:
            passed_count += 1
        details.append(
            {
                "指标": f"{label}（{unit}）",
                "2025现期": current,
                "同比增减幅(%)": rate,
                "服务端权威2024基期": round(expected, 2),
                "学生填报值": val_str or "未填",
                "相对误差(%)": rel_err_pct,
                "服务端0.5%误差复算": "通过" if server_ok else "未通过或未填",
            }
        )
    return {
        "复算通过项数": f"{passed_count}/{len(ref_list)}",
        "全部通过": len(ref_list) > 0 and passed_count == len(ref_list),
        "逐项复算明细": details,
    }


def summarize_platform_ai_audit(
    db: Optional[Session],
    *,
    user_id: Optional[int],
    chapter_id: int,
    until_dt: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Aggregate authoritative server ai_audit_logs (action='invoke') for this student & chapter up to submission time."""
    if db is None or user_id is None:
        return {
            "observedSuccessfulInvocations": 0,
            "blockedCount": 0,
            "failedCount": 0,
            "topics": [],
            "summaryText": "本平台观测到成功调用 0 次（学生独立未使用平台老猴子，不按调用次数扣分；是否使用外部工具以学生声明与来源记录为准）",
        }

    stmt = (
        select(AiAuditLog)
        .where(
            AiAuditLog.user_id == user_id,
            AiAuditLog.chapter_id == chapter_id,
            AiAuditLog.action == "invoke",
        )
        .order_by(AiAuditLog.created_at.asc())
    )
    rows = list(db.scalars(stmt).all())
    cutoff = as_utc(until_dt)

    success = 0
    blocked = 0
    failed = 0
    topics: List[str] = []
    seen_topics = set()
    for row in rows:
        row_dt = as_utc(row.created_at)
        if cutoff is not None and row_dt is not None and row_dt > cutoff + timedelta(seconds=2):
            continue
        if int(row.status_code or 0) == 200:
            success += 1
            preview = re.sub(r"\s+", " ", str(row.prompt_preview or "")).strip()[:40]
            if preview and preview not in seen_topics and len(topics) < 5:
                seen_topics.add(preview)
                topics.append(preview)
        elif int(row.status_code or 0) == 403 or row.blocked_reason in ("NO_AI_LOCKED", "GATE_LOCKED"):
            blocked += 1
        else:
            failed += 1

    if success == 0:
        summary = "本平台观测到成功调用 0 次（学生独立未使用平台老猴子，不按调用次数扣分；是否使用外部工具以学生声明与来源记录为准）"
        if blocked > 0 or failed > 0:
            summary += f"；另记录到边界拦截 {blocked} 次、未成功请求 {failed} 次。"
    else:
        topic_part = f"；提问主题摘录：{'；'.join(topics)}" if topics else ""
        extra_part = f"（另拦截 {blocked} 次、失败 {failed} 次）" if (blocked or failed) else ""
        summary = f"本平台观测到成功调用老猴子 {success} 次{extra_part}{topic_part}（频次仅作背景，核查质量以来源与笔记为准）。"

    return {
        "observedSuccessfulInvocations": success,
        "blockedCount": blocked,
        "failedCount": failed,
        "topics": topics,
        "summaryText": summary,
    }


def _clip(text: Any, limit: int = 1200) -> str:
    s = str(text or "").strip()
    if not s:
        return ""
    if len(s) <= limit:
        return s
    return s[: max(0, limit - 12)].rstrip() + "…（略）"


def _localize_attachment_kind(kind: Any) -> str:
    k = str(kind or "").strip()
    m = re.fullmatch(r"chart_(\d+)", k, re.IGNORECASE)
    if m:
        return f"表{m.group(1).zfill(2)} Excel 图证"
    mapping = {
        "report": "专题报告",
        "slides": "PPT 汇报",
        "audio": "音频讲解",
        "mindmap": "思维导图",
        "photo": "现场图片",
        "site_photo": "路口现场图",
        "image": "图片附件",
        "attachment": "通用附件",
    }
    return mapping.get(k.lower(), k or "通用附件")


def _format_attachments_for_prompt(attachment_summaries: Optional[List[Dict[str, Any]]]) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    for item in (attachment_summaries or []):
        entry: Dict[str, Any] = {
            "文件名": item.get("name") or "未命名附件",
            "附件类别": _localize_attachment_kind(item.get("kind")),
            "格式": item.get("ext") or "",
            "大小(字节)": item.get("sizeBytes") or 0,
            "解析状态": item.get("statusLabel") or item.get("extractStatus") or "",
        }
        if item.get("visionLabel"):
            entry["多模态视觉图编号"] = str(item["visionLabel"])
        if item.get("metaNote"):
            entry["附件关联说明"] = _clip(item["metaNote"], 400)
        preview = str(item.get("previewText") or "").strip()
        if preview:
            entry["附件提取正文"] = wrap_untrusted_attachment_text(preview)
        out.append(entry)
    return out


def _extract_server_meditation_info(
    server_progress: Optional[ChapterProgress],
    client_started: Any = None,
    client_sealed: Any = None,
) -> Dict[str, Any]:
    """Merge authoritative server meditation timestamps (UTC -> Beijing time) with explicit no-duration-scoring note."""
    srv_start = as_utc(server_progress.meditation_started_at) if server_progress else None
    srv_seal = as_utc(server_progress.meditation_sealed_at) if server_progress else None
    srv_med = (server_progress.meditation_data or {}) if server_progress else {}

    info: Dict[str, Any] = {}
    if srv_start or srv_seal:
        info["时序来源"] = "服务端权威封签记录"
        if srv_start:
            info["打坐开始时间(北京时间)"] = format_beijing_time(srv_start)
        if srv_seal:
            info["封签完成时间(北京时间)"] = format_beijing_time(srv_seal)
        if srv_start and srv_seal:
            elapsed = max(0, int((srv_seal - srv_start).total_seconds()))
            info["服务端实际耗时(秒)"] = elapsed
    else:
        b_start = format_beijing_time(client_started)
        b_seal = format_beijing_time(client_sealed)
        if b_start or b_seal:
            info["时序来源"] = "学生端本地记录（服务端无独立封签时间戳）"
            if b_start:
                info["打坐开始时间(北京时间)"] = b_start
            if b_seal:
                info["封签完成时间(北京时间)"] = b_seal

    info["计时规则说明"] = "以上时间仅作先后顺序参考，不以打坐时长或是否满5分钟计分。"
    if isinstance(srv_med.get("sealedNotes"), dict) and srv_med.get("sealedNotes"):
        info["_sealedNotes"] = srv_med.get("sealedNotes")
    elif isinstance(srv_med.get("notes"), dict) and srv_med.get("notes"):
        info["_sealedNotes"] = srv_med.get("notes")
    return info


def _student_ai_declaration_text(process: Dict[str, Any]) -> str:
    decl = process.get("aiDeclaration")
    if isinstance(decl, dict):
        label = str(decl.get("label") or "").strip()
        mode = str(decl.get("mode") or "").strip()
        note = str(decl.get("note") or "").strip()
        if label:
            return f"{label}" + (f"（说明：{note}）" if note else "")
        if mode == "independent":
            return "学生呈卷声明：本次独立完成（未使用 AI）"
        if mode == "ai_assisted":
            return "学生呈卷声明：借助平台老猴子/外部 AI 辅助并已核查" + (f"（{note}）" if note else "")
    elif isinstance(decl, str) and decl.strip():
        return decl.strip()
    return "未单独填写 AI 使用声明（若平台观测调用 0 次，按独立完成对待并直接结合来源与笔记评分）"


def _build_ch1_evidence(
    process: Dict[str, Any],
    *,
    server_progress: Optional[ChapterProgress],
    ai_audit_summary: Dict[str, Any],
    attachment_summaries: List[Dict[str, Any]],
) -> Dict[str, Any]:
    country_names = _load_ch1_country_names()
    own_id = str(process.get("id") or "").strip()
    own_name = country_names.get(own_id, own_id or "未领签")

    notes = process.get("notes") if isinstance(process.get("notes"), dict) else {}
    med_info = _extract_server_meditation_info(
        server_progress,
        client_started=process.get("started"),
        client_sealed=process.get("sealed"),
    )
    srv_sealed_notes = med_info.pop("_sealedNotes", None) or {}
    # Strictly isolate meditation original answer (what / why / reason) from later submission reflection!
    med_what = _clip(srv_sealed_notes.get("what") or notes.get("what"), 800)
    med_why = _clip(srv_sealed_notes.get("why") or notes.get("why"), 800)
    med_reason = _clip(srv_sealed_notes.get("reason") or notes.get("reason"), 800)
    pred_key = str(process.get("prediction") or "").strip()

    meditation_block = {
        **med_info,
        "封签状态": "已封签" if (process.get("sealed") or (server_progress and server_progress.meditation_sealed_at)) else "未封签",
        "每十万人口死亡率最低标杆梯队洲域预判": CH1_PREDICTION_LABELS.get(pred_key.lower(), pred_key or "未选择"),
        "打坐封签原答_国家事故特点": med_what or "未填写",
        "打坐封签原答_成因分析": med_why or "未填写",
        "打坐封签原答_预判依据": med_reason or "未填写",
        "严格边界提示": "以上仅含打坐封签原答（对应每十万人口死亡率最低标杆梯队洲域预判），绝对不含后来提交的呈卷反思。",
    }

    # Proof work & scale work
    proof_work = process.get("proofWork") if isinstance(process.get("proofWork"), dict) else {}
    own_pw = proof_work.get(own_id) if isinstance(proof_work.get(own_id), dict) else {}
    proof_entries: List[Dict[str, Any]] = []
    if own_pw:
        raw_dir = str(own_pw.get("trendDir") or "").strip()
        dir_label = CH1_TREND_DIR_LABELS.get(raw_dir.lower(), raw_dir or "未选")
        proof_entries.append(
            {
                "国家": own_name,
                "近十年走势摘录": f"{own_pw.get('trendStart') or '未填'} → {own_pw.get('trendEnd') or '未填'}（趋势：{dir_label}）",
                "查证来源注记": _clip(own_pw.get("trendSource"), 300) or "未填",
                "统计口径与定义笔记": _clip(own_pw.get("scopeNote"), 600) or "未填",
                "突出事故特点归纳": _clip(own_pw.get("featuresNote"), 600) or "未填",
                "落章时间(北京时间)": format_beijing_time(own_pw.get("stampedAt")) or "未记录",
            }
        )
    else:
        legacy_proof = process.get("proof") if isinstance(process.get("proof"), dict) else {}
        if legacy_proof:
            proof_entries.append({"旧版译证记录": _clip(json.dumps(legacy_proof, ensure_ascii=False), 800)})

    scale_work = process.get("scaleWork") if isinstance(process.get("scaleWork"), dict) else {}
    weighings = process.get("weighings") if isinstance(process.get("weighings"), list) else []
    last_w = weighings[-1] if (weighings and isinstance(weighings[-1], dict)) else {}

    raw_metric_key = str(
        last_w.get("metric")
        or scale_work.get("selectedMetric")
        or scale_work.get("metric")
        or scale_work.get("mode")
        or ""
    ).strip()
    metric_label = (
        str(last_w.get("selectedMetricTitle") or "").strip()
        or CH1_METRIC_LABELS.get(raw_metric_key.lower(), raw_metric_key)
        or "每十万人口死亡率（人 / 10万人）"
    )
    num_val = last_w.get("numInput") if last_w.get("numInput") not in (None, "") else scale_work.get("numInput")
    den_val = last_w.get("denInput") if last_w.get("denInput") not in (None, "") else scale_work.get("denInput")
    factor_val = last_w.get("factorInput") if last_w.get("factorInput") not in (None, "") else scale_work.get("factorInput")
    calc_raw = (
        last_w.get("calcInput")
        if last_w.get("calcInput") not in (None, "")
        else (
            last_w.get("calcValue")
            if last_w.get("calcValue") not in (None, "")
            else (
                scale_work.get("calcInput")
                if scale_work.get("calcInput") not in (None, "")
                else (scale_work.get("result") or scale_work.get("answer"))
            )
        )
    )
    unit_txt = str(last_w.get("unit") or "").strip()
    calc_display = f"{calc_raw} {unit_txt}".strip() if calc_raw not in (None, "") else "未填"

    scale_block: Dict[str, Any] = {
        "正式称衡次数": len(weighings),
        "所选换算指标": metric_label,
        "分子输入": str(num_val).strip() if num_val not in (None, "") else "未填",
        "分母输入": str(den_val).strip() if den_val not in (None, "") else "未填",
        "换算倍率": str(factor_val).strip() if factor_val not in (None, "") else "未填",
        "学生手算结果": calc_display,
    }
    if last_w.get("summary"):
        scale_block["最近正式称衡摘要"] = _clip(last_w.get("summary"), 240)
    weighed_at = format_beijing_time(last_w.get("at") or scale_work.get("weighedAt"))
    if weighed_at:
        scale_block["最近称衡时间(北京时间)"] = weighed_at

    ai_usage = process.get("aiUsage") if isinstance(process.get("aiUsage"), dict) else {}
    opened_docs = ai_usage.get("docs") if isinstance(ai_usage.get("docs"), list) else []

    cleared_ids = [str(x).strip().lower() for x in (process.get("cleared") or []) if str(x).strip()]
    cleared_names = [country_names.get(cid, cid) for cid in cleared_ids]
    analysis_summary = _clip(notes.get("analysis"), 1800)
    formatted_atts = _format_attachments_for_prompt(attachment_summaries)

    if len(cleared_ids) >= 1:
        atlas_status = f"星图已达标（已点亮 {len(cleared_ids)} 国；玩法仅要求点亮 ≥1 国即满足揭榜条件，不要求点满 43 国）"
    else:
        atlas_status = "尚未点亮星图国家（玩法要求至少点亮 1 国）"

    if formatted_atts:
        atts_value: Any = formatted_atts
    elif analysis_summary:
        atts_value = ["未另附报告文件（学生以核心摘要直交，按现行玩法完全有效，请直接依据上方报告核心摘要评分）"]
    else:
        atts_value = ["未上传报告附件且未填核心摘要"]

    return {
        "本局研读国家": own_name,
        "独立打坐封签原答（对应c1-06）": meditation_block,
        "AI协作与原件来源核查（对应c1-08）": {
            "学生AI使用声明": _student_ai_declaration_text(process),
            "平台老猴子调用观测": ai_audit_summary["summaryText"],
            "打开过的原件资料编号": opened_docs or ["无记录"],
            "译云原件查证与口径笔记": proof_entries or ["无译云笔记记录"],
            "归一换算留痕": scale_block,
        },
        "个人星图拼图与多国比较（对应c1-09）": {
            "星图揭榜状态": atlas_status,
            "已点亮国家清单": cleared_names[:20] or ["尚未点亮"],
            "星图与中国对照边界说明": "本平台星图仅涵盖 43 个国际附件国家，星图本身无中国节点或中国勾选标记；中国数据由学生在专题报告或核心摘要中自行查证对比，严禁因星图无中国标记或未点满 43 国扣分。",
            "呈卷材料口径说明": "正式呈卷支持上传完整专题报告附件或直接填写核心摘要二选一（亦可同时提交），均属有效交付。",
            "报告核心摘要": analysis_summary or "未在网页摘要栏填写（请同步核查下方专题报告附件正文）",
            "上传专题报告与附件提取": atts_value,
        },
        "呈卷反思（独立于打坐原答）": _clip(notes.get("reflection"), 1200) or "未填写",
    }


def _build_ch2_evidence(
    process: Dict[str, Any],
    *,
    server_progress: Optional[ChapterProgress],
    ai_audit_summary: Dict[str, Any],
    attachment_summaries: List[Dict[str, Any]],
) -> Dict[str, Any]:
    med_info = _extract_server_meditation_info(
        server_progress,
        client_started=process.get("meditationStartedAt"),
        client_sealed=process.get("meditationSealedAt"),
    )
    srv_notes = med_info.pop("_sealedNotes", None) or {}

    decisions = process.get("decisions") if isinstance(process.get("decisions"), dict) else {}
    decision_rows = []
    for cid, meta in CH2_CARDS.items():
        stu_choice = decisions.get(cid)
        decision_rows.append(
            {
                "线索卡": meta["title"],
                "学生分类": CH2_DECISION_LABELS.get(str(stu_choice), "未辨认"),
                "参考类别": meta["ref"],
            }
        )

    assignments = process.get("assignments") if isinstance(process.get("assignments"), dict) else {}
    role_links = {}
    for r_idx, r_name in CH2_ROLES.items():
        cids = assignments.get(r_idx) or assignments.get(int(r_idx)) or []
        labeled = [CH2_CARDS[cid]["title"] if cid in CH2_CARDS else str(cid) for cid in cids]
        role_links[r_name] = labeled or ["未关联"]

    chain = process.get("chain") if isinstance(process.get("chain"), dict) else {}
    person_analysis = process.get("personAnalysis") if isinstance(process.get("personAnalysis"), dict) else {}
    analysis_readable = {}
    for idx_str in ("0", "1", "2"):
        txt = person_analysis.get(idx_str) or person_analysis.get(int(idx_str)) or ""
        analysis_readable[CH2_ROLES[idx_str]] = _clip(txt, 1000) or "未填写"

    return {
        "无AI独立首判原答（对应c2-06）": {
            **med_info,
            "封签完成": bool(process.get("thoughtDone")),
            "初步判断原答": _clip(srv_notes.get("what") or process.get("judgment"), 1000) or "未填写",
            "判断依据与边界原答": _clip(srv_notes.get("why") or process.get("rationale"), 1200) or "未填写",
            "补充待核边界": _clip(process.get("boundary"), 600) or "已并入判断依据或未单列",
        },
        "个人兼听拼图与证据链（对应c2-08）": {
            "七张线索卡辨认记录": decision_rows,
            "五方视角线索关联": role_links,
            "经过链（已知事实）": _clip(chain.get("event"), 1200) or "未填写",
            "待核链（缺失待查信息）": _clip(chain.get("gap"), 1200) or "未填写",
        },
        "审慎归责与三维分析及附件对策（对应c2-09）": {
            "音频核评边界说明": "本项基于独立首判、待核链、三类参与者三维人因分析与 PPT 提取正文评分；音频附件未转写，音频表达由教师核听，严禁因音频无文字误判内容缺失。",
            "三类参与者三维人因分析": analysis_readable,
            "平台老猴子调用观测": ai_audit_summary["summaryText"],
            "PPT与音频附件提取": _format_attachments_for_prompt(attachment_summaries) or ["未上传附件"],
        },
    }


def _build_ch3_evidence(
    process: Dict[str, Any],
    *,
    ai_audit_summary: Dict[str, Any],
    attachment_summaries: List[Dict[str, Any]],
) -> Dict[str, Any]:
    file_names = []
    sub = process.get("submission") if isinstance(process.get("submission"), dict) else {}
    if isinstance(sub.get("fileNames"), list):
        file_names = [str(x) for x in sub["fileNames"] if str(x).strip()]
    return {
        "可读证据口径说明": "c3-07、c3-08、c3-09 均接受导图视觉原图、XMind/MM/PDF/DOCX 提取正文或学生调研反思中的任一可读证据，请结合直接看到的导图画面与文本记录按子项拆分客观打分。",
        "上传导图与调研附件提取（对应c3-07/c3-08/c3-09）": _format_attachments_for_prompt(attachment_summaries)
        or ([{"文件名列表": file_names, "说明": "附件未提取到文本层"}] if file_names else ["未上传附件"]),
        "学生调研反思与组织说明": _clip(process.get("reflection"), 2000) or "未填写",
        "AI使用声明与平台观测": {
            "学生AI使用声明": _student_ai_declaration_text(process),
            "平台老猴子调用观测": ai_audit_summary["summaryText"],
        },
    }


def _build_ch4_evidence(
    process: Dict[str, Any],
    *,
    server_reading: Optional[Dict[str, Any]],
    ai_audit_summary: Dict[str, Any],
    attachment_summaries: List[Dict[str, Any]],
) -> Dict[str, Any]:
    site = process.get("site") if isinstance(process.get("site"), dict) else {}
    prescription = process.get("prescription") if isinstance(process.get("prescription"), dict) else {}

    return {
        "路口选点与个人独立诊断（对应c4-08）": {
            "信号交叉口具体位置": _clip(site.get("location"), 400) or "未填写",
            "安全隐患与事故诱发机理综合分析": _clip(site.get("survey"), 2500) or "未填写",
        },
        "分析到整改处方的过程完整性（对应c4-09）": {
            "整改建议、实施主体与复核措施": _clip(prescription.get("measures"), 2000) or "未填写",
            "评分口径说明": "本关现行表单不设历史改稿次数要求，首稿逻辑完整即可得高分；重点核对诊断证据与标准对应（4分）、整改处方针对性（4分）及复核办法（2分）。",
        },
        "规范查证诚信与来源核对（对应c4-10）": {
            "评分边界说明": "《公路项目安全性评价规范》阅读时长与确认已由 c4-07 服务端独立计分，本项仅聚焦规范出处、版本、适用范围与待核诚实边界，切勿因阅读时长重复扣分。",
            "参考国家标准与条款清单": _clip(site.get("standards"), 1500) or "未填写",
            "学生AI使用声明": _student_ai_declaration_text(process),
            "平台老猴子调用观测": ai_audit_summary["summaryText"],
        },
        "图文诊断报告与现场图片附件": _format_attachments_for_prompt(attachment_summaries) or ["未上传报告附件"],
    }


def _build_ch5_evidence(
    process: Dict[str, Any],
    *,
    server_progress: Optional[ChapterProgress],
    ai_audit_summary: Dict[str, Any],
    attachment_summaries: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Strictly read sealed valid `submission` evidence, dropping stale draft links/charts."""
    meta = _load_ch5_real_meta()
    table_titles = meta.get("tables") or {}

    sealed_sub = process.get("submission") if isinstance(process.get("submission"), dict) else {}
    use_sealed = bool(sealed_sub)
    src = sealed_sub if use_sealed else process

    # 1. Prediction & reflection
    pred_obj = src.get("prediction") if isinstance(src.get("prediction"), dict) else {}
    pred_answers = pred_obj.get("answers") if isinstance(pred_obj.get("answers"), dict) else pred_obj
    med_info = _extract_server_meditation_info(
        server_progress,
        client_started=process.get("started"),
        client_sealed=pred_obj.get("at") or (process.get("initialSeal") or {}).get("at"),
    )
    med_info.pop("_sealedNotes", None)

    # 2. Audits summary (21 tables — drop legacy removed "存疑" count)
    audits = src.get("audits") if isinstance(src.get("audits"), dict) else {}
    in_chain = sum(1 for a in audits.values() if isinstance(a, dict) and a.get("status") == "入链")

    # 3. Valid charts ONLY (from sealed submission.charts)
    charts_dict = src.get("charts") if isinstance(src.get("charts"), dict) else {}
    chart_list = []
    for tid, cobj in charts_dict.items():
        if not isinstance(cobj, dict):
            continue
        t_key = str(tid).zfill(2)
        t_info = table_titles.get(t_key) or {}
        chart_list.append(
            {
                "源表": f"表{t_key}·{t_info.get('title') or tid}",
                "图题": _clip(cobj.get("title") or cobj.get("filename"), 120) or "未命名图表",
                "学生图表备注": _clip(cobj.get("note") or cobj.get("caption"), 400) or "无备注",
                "上传时间(北京时间)": format_beijing_time(cobj.get("at") or cobj.get("uploadedAt")) or "未记录",
            }
        )

    # 4. Valid links & caseBoards ONLY (strictly exclude isolated/invalid links!)
    raw_links = src.get("links") if isinstance(src.get("links"), list) else []
    valid_links = []
    for lk in raw_links[:30]:
        if not isinstance(lk, dict):
            continue
        a_id = str(lk.get("a") or "").replace("chart:", "")
        b_id = str(lk.get("b") or "").replace("chart:", "")
        a_lbl = f"表{a_id.zfill(2)}·{(table_titles.get(a_id.zfill(2)) or {}).get('title', a_id)}"
        b_lbl = f"表{b_id.zfill(2)}·{(table_titles.get(b_id.zfill(2)) or {}).get('title', b_id)}"
        clue_lbl = CH5_CLUE_LABELS.get(str(lk.get("clue") or ""), str(lk.get("clue") or ""))
        valid_links.append(f"{clue_lbl}：{a_lbl} ↔ {b_lbl}")

    case_boards = src.get("caseBoards") if isinstance(src.get("caseBoards"), dict) else {}
    board_reasonings = {}
    for cid, bobj in case_boards.items():
        if isinstance(bobj, dict) and str(bobj.get("reasoning") or "").strip():
            board_reasonings[CH5_CLUE_LABELS.get(cid, cid)] = _clip(bobj.get("reasoning"), 1000)

    # 5. Authoritative server recalculation of Table 13 YoY
    yoy_check = verify_ch5_yoy(src.get("yoy"))

    raw_angle = str(pred_answers.get("angle") or "").strip()
    angle_label = CH5_ANGLE_LABELS.get(raw_angle.lower(), raw_angle or "未选")

    return {
        "数据口径说明": "仅采用正式封存的有效证据（已剔除草稿区残留与已隔离失效连线）。" if use_sealed else "历史快照无独立封存子节点，已按可见字段整理。",
        "案前独立预判与复盘对照（对应c5-06）": {
            **med_info,
            "案前主因预判维度": angle_label,
            "案前选定主因": pred_answers.get("causes") or [],
            "案前预判理由原答": _clip(pred_answers.get("text"), 1000) or "未填写",
            "是否已拆封预判卡": bool(process.get("torn") or src.get("reflection")),
            "定案复盘反思": _clip(src.get("reflection"), 1200) or "未填写",
            "改善与调查建议": _clip(src.get("suggestion"), 1200) or "未填写",
        },
        "跨表推理与表13同比反算（对应c5-08）": {
            "有效跨表串联": valid_links or ["无有效串联"],
            "各案情独立推论": board_reasonings or ({"综合推论": _clip(src.get("reasoning"), 1000)} if src.get("reasoning") else {"说明": "未填写"}),
            "表13同比反算服务端独立复算": yoy_check,
            "表13趋势解读原答": _clip(src.get("interpretation"), 1000) or "未填写",
        },
        "过程与来源留痕（对应c5-09）": {
            "卷五达标门槛说明": "本关玩法门槛为：完成 21 表验卷 + 上传至少 1 张本人制作的 Excel 图表（不要求画满 21 张图） + 有效跨表串联推论 + 表 13 四项同比反算。",
            "21表验卷汇总": f"已核验 {len(audits)} / 21 张原表（已确认入链 {in_chain} 张）",
            "有效Excel图证清单": chart_list or ["无有效图证"],
            "附件提取与视觉图证": _format_attachments_for_prompt(attachment_summaries) or ["无绑定附件"],
            "平台老猴子调用观测": ai_audit_summary["summaryText"],
        },
    }


def _build_ch6_evidence(
    process: Dict[str, Any],
    *,
    server_progress: Optional[ChapterProgress],
    ai_audit_summary: Dict[str, Any],
    attachment_summaries: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Strip huge static `materialSnapshot` full text, align four-color labels to ch6-shenhuan-data.js,
    and convert all internal IDs (p1..p4, v1..v3, M1..M3, categories, bands) into concise Chinese."""
    pack = _load_ch6_pack()
    packet_labels = _load_ch6_packet_labels()
    card_meta = dict(_load_ch6_card_meta())
    question_meta = _load_ch6_questions()
    measure_titles = dict(_load_ch6_measures())
    audit_elements = _load_ch6_audit_elements()
    band_labels = _load_ch6_bands()

    mat_snap = process.get("materialSnapshot") if isinstance(process.get("materialSnapshot"), dict) else {}
    for pkt in (mat_snap.get("packets") or []):
        if isinstance(pkt, dict):
            for c in (pkt.get("cards") or []):
                if isinstance(c, dict) and c.get("id") and c.get("title"):
                    cid = str(c["id"])
                    prev = card_meta.get(cid, {})
                    card_meta[cid] = {
                        "title": str(c.get("title") or prev.get("title") or "").strip(),
                        "source": str(c.get("source") or prev.get("source") or "").strip(),
                        "ramp": str(c.get("ramp") or prev.get("ramp") or "").strip(),
                        "missing": str(c.get("missing") or prev.get("missing") or "").strip(),
                    }
    for m in (mat_snap.get("measures") or []):
        if isinstance(m, dict) and m.get("id"):
            measure_titles[str(m["id"])] = str(m.get("title") or measure_titles.get(str(m["id"])) or m["id"]).strip()

    med = process.get("meditation") if isinstance(process.get("meditation"), dict) else {}
    med_notes = med.get("notes") if isinstance(med.get("notes"), dict) else {}
    med_info = _extract_server_meditation_info(
        server_progress,
        client_started=med.get("started"),
        client_sealed=med.get("sealed"),
    )
    srv_notes = med_info.pop("_sealedNotes", None) or {}

    # Four-color evidence (authoritative per-color card whitelist + dedup + concise card title & source)
    color_whitelist: Dict[str, List[str]] = {
        k: list(v) for k, v in _load_ch6_color_card_ids().items()
    }
    for pkt in (mat_snap.get("packets") or []):
        if isinstance(pkt, dict) and pkt.get("id"):
            pid_snap = str(pkt["id"]).strip()
            if not color_whitelist.get(pid_snap):
                color_whitelist[pid_snap] = [
                    str(c["id"]).strip()
                    for c in (pkt.get("cards") or [])
                    if isinstance(c, dict) and c.get("id")
                ]

    evidence_raw = process.get("evidence") if isinstance(process.get("evidence"), dict) else {}
    four_color: Dict[str, Any] = {}
    sealed_colors = 0
    for pid in ("red", "blue", "green", "yellow"):
        plabel = packet_labels.get(pid, CH6_PACKET_LABELS[pid])
        ev = evidence_raw.get(pid) if isinstance(evidence_raw.get(pid), dict) else {}
        raw_cids = ev.get("cards") if isinstance(ev.get("cards"), list) else []
        allowed_set = set(color_whitelist.get(pid) or [])
        valid_cids: List[str] = []
        seen_cids = set()
        for raw_cid in raw_cids:
            cid_str = str(raw_cid or "").strip()
            if not cid_str or cid_str in seen_cids:
                continue
            if allowed_set and cid_str not in allowed_set:
                continue
            seen_cids.add(cid_str)
            valid_cids.append(cid_str)
        card_entries = []
        for cid_str in valid_cids:
            cm = card_meta.get(cid_str) or {}
            title = cm.get("title") or "缺项卡片（未匹配权威名录）"
            entry: Dict[str, Any] = {"卡片名称": title}
            if cm.get("source"):
                entry["简明出处"] = cm["source"]
            if cm.get("missing"):
                entry["已知待核边界"] = _clip(cm["missing"], 120)
            card_entries.append(entry)
        saved_at = format_beijing_time(ev.get("savedAt"))
        if len(valid_cids) >= 1 and saved_at:
            sealed_colors += 1
        four_color[plabel] = {
            "已选有效卡片数": len(valid_cids),
            "核对材料卡": card_entries or ["未勾选"],
            "学生取证笔记": _clip(ev.get("note"), 500) or "（主要填写在下方随关问题中）",
            "封存时间(北京时间)": saved_at or "未封存",
        }

    four_color_status = (
        "四色均已勾选至少 1 张有效卡片并封存（已完全满足本关每色至少选 1 张并封存的玩法要求，不因每色仅选 1 张判缺卡）"
        if sealed_colors == 4
        else f"已完成 {sealed_colors}/4 色卷宗的选卡并封存（玩法要求每色至少选 1 张有效卡片并封存）"
    )

    known_gaps = [
        str(g.get("title") or "").strip()
        for g in (pack.get("gaps") or [])
        if isinstance(g, dict) and g.get("title")
    ]

    chain_ans = process.get("chainAnswers") if isinstance(process.get("chainAnswers"), dict) else {}

    def _format_chain_questions(qids: tuple) -> List[Dict[str, str]]:
        rows: List[Dict[str, str]] = []
        for qid in qids:
            ans = _clip(chain_ans.get(qid), 600)
            if not ans:
                continue
            qm = question_meta.get(qid) or {}
            row: Dict[str, str] = {
                "题干": qm.get("text") or "随关分析题",
                "学生作答": ans,
            }
            if qm.get("source"):
                row["题意出处与边界"] = _clip(qm["source"], 160)
            rows.append(row)
        return rows

    phenomenon_rows = _format_chain_questions(("p1", "p2", "p3", "p4"))
    essence_hearing_rows = _format_chain_questions(("e1", "e2", "e3", "m4"))
    method_value_rows = _format_chain_questions(("m1", "m2", "m3", "v1", "v2", "v3"))

    hearings_raw = process.get("hearings") if isinstance(process.get("hearings"), list) else []
    hearings_clean = [
        {
            "听证角色": str(h.get("role") or "参与方"),
            "回应要点": _clip(h.get("claim"), 400) or "未填",
            "支撑证据": _clip(h.get("evidence"), 300) or "未填",
            "引用条款": _clip(h.get("clause"), 200) or "未填",
        }
        for h in hearings_raw[:6]
        if isinstance(h, dict) and (h.get("claim") or h.get("evidence") or h.get("clause"))
    ]

    citations = process.get("citations") if isinstance(process.get("citations"), list) else []
    cit_summary = []
    for c in citations[:6]:
        if not isinstance(c, dict):
            continue
        is_self_rep = bool(c.get("selfReported"))
        cit_summary.append(
            {
                "规范名称": str(c.get("title") or "规范查证"),
                "来源": str(c.get("source") or "外部学习通平台"),
                "核查说明": (
                    "外部学习通平台参与确认（本系统不抓取学习通原文记录，不因本系统无记录扣分）"
                    if is_self_rep
                    else _clip(c.get("text"), 240)
                ),
            }
        )

    verdicts_raw = process.get("verdicts") if isinstance(process.get("verdicts"), dict) else {}
    verdicts_clean = {}
    for mid, vobj in verdicts_raw.items():
        if not isinstance(vobj, dict):
            continue
        scheme_name = measure_titles.get(str(mid), "整改方案")
        raw_band = str(vobj.get("band") or "").strip().upper()
        raw_cat = str(vobj.get("category") or "").strip()
        verdicts_clean[scheme_name] = {
            "裁决档位": band_labels.get(raw_band, raw_band or "未选"),
            "对应审计问题类别": audit_elements.get(raw_cat, raw_cat or "未选"),
            "裁决与整改依据": _clip(vobj.get("reason"), 800) or "未填写",
        }

    solemn = process.get("solemn") if isinstance(process.get("solemn"), dict) else {}

    return {
        "无AI独立首判原答（对应c6-06）": {
            **med_info,
            "优先排查对象": _clip(srv_notes.get("what") or med_notes.get("what"), 800) or "未填写",
            "判断依据": _clip(srv_notes.get("why") or med_notes.get("why"), 800) or "未填写",
            "待核缺口资料": _clip(srv_notes.get("reason") or med_notes.get("reason"), 800) or "未填写",
        },
        "个人四色取证完整性（对应c6-07）": {
            "四色取证达标判定": four_color_status,
            "本案已知未随附缺项资料": known_gaps or ["审计报告与设计说明等原件未随附，明确标注待核属严谨表现"],
            "四色卷宗核对记录": four_color,
            "现象层随关分析": phenomenon_rows or ["未填写"],
            "本质层与听证随关分析": essence_hearing_rows or ["未填写"],
            **({"三方听证质证记录": hearings_clean} if hearings_clean else {}),
            "外部学习通查规参与确认": cit_summary or ["外部学习通平台参与确认（不因本系统无原文记录扣分）"],
            "平台老猴子调用观测": ai_audit_summary["summaryText"],
        },
        "生命判决书与职业责任（对应c6-09）": {
            "30秒肃穆状态": "已完成30秒肃穆" if solemn.get("completed") else "未记录完成",
            "四档裁决与整改方案摘要": verdicts_clean or {"说明": "未填写"},
            "方法层与价值层随关分析": method_value_rows or ["未填写"],
            "独立生命判决书结语": _clip(process.get("soul"), 1500) or "未填写",
        },
        **({"绑定附件": _format_attachments_for_prompt(attachment_summaries)} if attachment_summaries else {}),
    }


def build_ch5_chart_meta_notes(process: Dict[str, Any]) -> Dict[str, str]:
    """Build {fileId: '图题 / 源表名 / 学生备注'} for Ch5 chart binary attachments."""
    meta = _load_ch5_real_meta()
    table_titles = meta.get("tables") or {}
    sub = process.get("submission") if isinstance(process.get("submission"), dict) else {}
    charts = sub.get("charts") if isinstance(sub.get("charts"), dict) else process.get("charts")
    if not isinstance(charts, dict):
        return {}
    out: Dict[str, str] = {}
    for tid, cobj in charts.items():
        if not isinstance(cobj, dict):
            continue
        fid = str(cobj.get("serverId") or cobj.get("id") or "").strip()
        if not fid:
            continue
        t_key = str(tid).zfill(2)
        t_name = (table_titles.get(t_key) or {}).get("title") or tid
        title = str(cobj.get("title") or cobj.get("filename") or "Excel图证").strip()
        note = str(cobj.get("note") or cobj.get("caption") or "").strip()
        desc = f"关联原表：表{t_key}·{t_name}；图题：{title}"
        if note:
            desc += f"；学生备注：{note[:200]}"
        out[fid] = desc
    return out


def build_structured_evidence(
    chapter_id: int,
    process: Dict[str, Any],
    *,
    server_progress: Optional[ChapterProgress] = None,
    server_reading: Optional[Dict[str, Any]] = None,
    ai_audit_summary: Optional[Dict[str, Any]] = None,
    attachment_summaries: Optional[List[Dict[str, Any]]] = None,
    submitted_at: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Build a clean, Chinese-labeled, rubric-aligned evidence package for Chapters 1-6."""
    audit = ai_audit_summary or {
        "observedSuccessfulInvocations": 0,
        "blockedCount": 0,
        "failedCount": 0,
        "topics": [],
        "summaryText": "本平台观测到成功调用 0 次（学生独立未使用平台老猴子，不按调用次数扣分；是否使用外部工具以学生声明与来源记录为准）",
    }
    atts = attachment_summaries or []
    header: Dict[str, Any] = {}
    if submitted_at is not None:
        header["正式呈卷时间(北京时间)"] = format_beijing_time(submitted_at)

    if chapter_id == 1:
        body = _build_ch1_evidence(
            process,
            server_progress=server_progress,
            ai_audit_summary=audit,
            attachment_summaries=atts,
        )
    elif chapter_id == 2:
        body = _build_ch2_evidence(
            process,
            server_progress=server_progress,
            ai_audit_summary=audit,
            attachment_summaries=atts,
        )
    elif chapter_id == 3:
        body = _build_ch3_evidence(
            process,
            ai_audit_summary=audit,
            attachment_summaries=atts,
        )
    elif chapter_id == 4:
        body = _build_ch4_evidence(
            process,
            server_reading=server_reading,
            ai_audit_summary=audit,
            attachment_summaries=atts,
        )
    elif chapter_id == 5:
        body = _build_ch5_evidence(
            process,
            server_progress=server_progress,
            ai_audit_summary=audit,
            attachment_summaries=atts,
        )
    elif chapter_id == 6:
        body = _build_ch6_evidence(
            process,
            server_progress=server_progress,
            ai_audit_summary=audit,
            attachment_summaries=atts,
        )
    else:
        body = {}

    return {**header, **body}
