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
    "europe": "欧洲高收入国家梯队（每十万人死亡率相对最低）",
    "asia": "亚洲国家梯队",
    "americas": "美洲国家梯队",
    "africa": "非洲国家梯队",
    "oceania": "大洋洲国家梯队",
}

CH5_METRIC_LABELS = {
    "accidents": ("事故次数", "起"),
    "deaths": ("死亡人数", "人"),
    "injuries": ("受伤人数", "人"),
    "loss": ("直接财产损失", "元"),
}

CH5_CLUE_LABELS = {
    "collision": "案情一·频数与致死背离",
    "fall": "案情二·初查与认定为何差5起",
    "road": "案情三·消失的36起去哪了",
    "transport": "案情四·无隔离与重点人车画像",
}

CH6_PACKET_LABELS = {
    "red": "红卷（事故与伤亡线索）",
    "blue": "蓝卷（线形与几何参数）",
    "green": "绿卷（设施与护栏条件）",
    "yellow": "黄卷（交通运行与管理方案）",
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
    """Extract {country_id: '中文名 (English)'} from ch1-country-archives-data.js without eval."""
    path = ROOT_DIR / "platform-v2" / "ch1-country-archives-data.js"
    if not path.is_file():
        return {}
    try:
        text = path.read_text(encoding="utf-8")
        # Quick regex extraction for "id":"xx", ... "name":"...", "en":"..."
        mapping: Dict[str, str] = {}
        for m in re.finditer(
            r'"id"\s*:\s*"([a-z0-9_-]{2,20})".{0,260}?"name"\s*:\s*"([^"]{1,40})"(?:.{0,120}?"en"\s*:\s*"([^"]{1,60})")?',
            text,
            re.DOTALL,
        ):
            cid, zh, en = m.group(1), m.group(2), m.group(3)
            if cid not in mapping:
                mapping[cid] = f"{zh}（{en}）" if en else zh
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
def _load_ch6_card_titles() -> Dict[str, str]:
    path = ROOT_DIR / "platform-v2" / "ch6-shenhuan-data.js"
    if not path.is_file():
        return {}
    try:
        text = path.read_text(encoding="utf-8")
        mapping: Dict[str, str] = {}
        for m in re.finditer(r"id\s*:\s*'([A-Za-z0-9_-]{1,12})'[^}]{0,120}?title\s*:\s*'([^']{1,60})'", text):
            mapping[m.group(1)] = m.group(2)
        for m in re.finditer(r'"id"\s*:\s*"([A-Za-z0-9_-]{1,12})"[^}]{0,120}?"title"\s*:\s*"([^"]{1,60})"', text):
            mapping[m.group(1)] = m.group(2)
        return mapping
    except Exception:
        return {}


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


def _format_attachments_for_prompt(attachment_summaries: Optional[List[Dict[str, Any]]]) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    for item in (attachment_summaries or []):
        entry: Dict[str, Any] = {
            "文件名": item.get("name") or "未命名附件",
            "附件类别": item.get("kind") or "attachment",
            "格式": item.get("ext") or "",
            "大小(字节)": item.get("sizeBytes") or 0,
            "解析状态": item.get("statusLabel") or item.get("extractStatus") or "",
        }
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
        "风险梯队预判": CH1_PREDICTION_LABELS.get(pred_key, pred_key or "未选择"),
        "打坐封签原答_国家事故特点": med_what or "未填写",
        "打坐封签原答_成因分析": med_why or "未填写",
        "打坐封签原答_预判依据": med_reason or "未填写",
        "严格边界提示": "以上仅含打坐封签原答，绝对不含后来提交的呈卷反思。",
    }

    # Proof work & scale work
    proof_work = process.get("proofWork") if isinstance(process.get("proofWork"), dict) else {}
    own_pw = proof_work.get(own_id) if isinstance(proof_work.get(own_id), dict) else {}
    proof_entries: List[Dict[str, Any]] = []
    if own_pw:
        proof_entries.append(
            {
                "国家": own_name,
                "近十年走势摘录": f"{own_pw.get('trendStart') or '未填'} → {own_pw.get('trendEnd') or '未填'}（趋势：{own_pw.get('trendDir') or '未选'}）",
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
    scale_block: Dict[str, Any] = {
        "称衡次数": len(weighings),
    }
    if scale_work:
        scale_block.update(
            {
                "所选指标": scale_work.get("metric") or scale_work.get("mode") or "每十万人死亡率",
                "分子输入": scale_work.get("numInput") or "未填",
                "分母输入": scale_work.get("denInput") or "未填",
                "倍率选择": scale_work.get("factorInput") or "未填",
                "学生手算结果": scale_work.get("result") or scale_work.get("answer") or "未填",
            }
        )
    if weighings:
        last_w = weighings[-1] if isinstance(weighings[-1], dict) else {}
        if last_w:
            scale_block["最近一次称衡记录"] = {
                k: v for k, v in last_w.items() if k not in ("at", "ts", "time")
            }

    ai_usage = process.get("aiUsage") if isinstance(process.get("aiUsage"), dict) else {}
    opened_docs = ai_usage.get("docs") if isinstance(ai_usage.get("docs"), list) else []

    cleared_ids = [str(x) for x in (process.get("cleared") or []) if str(x).strip()]
    cleared_names = [country_names.get(cid, cid) for cid in cleared_ids]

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
            "散云星图已点亮国家数": f"{len(cleared_ids)} / 43 国",
            "已点亮国家清单": cleared_names[:20],
            "是否完成中国数据对照标记": bool(process.get("china")),
            "报告核心摘要": _clip(notes.get("analysis"), 1800) or "未在网页摘要栏填写（请同步核查下方专题报告附件正文）",
            "上传专题报告与附件提取": _format_attachments_for_prompt(attachment_summaries) or ["未上传报告附件"],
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
                "线索卡": f"{cid} · {meta['title']}",
                "学生分类": CH2_DECISION_LABELS.get(str(stu_choice), "未辨认"),
                "参考类别": meta["ref"],
            }
        )

    assignments = process.get("assignments") if isinstance(process.get("assignments"), dict) else {}
    role_links = {}
    for r_idx, r_name in CH2_ROLES.items():
        cids = assignments.get(r_idx) or assignments.get(int(r_idx)) or []
        labeled = [f"{cid}({CH2_CARDS[cid]['title']})" if cid in CH2_CARDS else str(cid) for cid in cids]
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
    reading_summary = "无服务端阅读记录"
    if isinstance(server_reading, dict) and server_reading:
        secs = int(server_reading.get("accumulatedSeconds") or 0)
        done = bool(server_reading.get("completed"))
        reading_summary = f"已累计有效阅读 {secs} 秒，{'已确认完整阅读' if done else '未确认完整阅读'}"

    return {
        "路口选点与个人独立诊断（对应c4-08）": {
            "信号交叉口具体位置": _clip(site.get("location"), 400) or "未填写",
            "安全隐患与事故诱发机理综合分析": _clip(site.get("survey"), 2500) or "未填写",
        },
        "分析到整改处方的过程完整性（对应c4-09）": {
            "整改建议、实施主体与复核措施": _clip(prescription.get("measures"), 2000) or "未填写",
            "过程修订留痕条数": len(process.get("history") or []) if isinstance(process.get("history"), list) else 0,
        },
        "规范查证诚信与来源核对（对应c4-10）": {
            "参考国家标准与条款清单": _clip(site.get("standards"), 1500) or "未填写",
            "国标阅读后台核验概况": reading_summary,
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

    # 2. Audits summary (21 tables)
    audits = src.get("audits") if isinstance(src.get("audits"), dict) else {}
    in_chain = sum(1 for a in audits.values() if isinstance(a, dict) and a.get("status") == "入链")
    doubt_cnt = sum(1 for a in audits.values() if isinstance(a, dict) and a.get("status") == "存疑")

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

    return {
        "数据口径说明": "仅采用正式封存的有效证据（已剔除草稿区残留与已隔离失效连线）。" if use_sealed else "历史快照无独立封存子节点，已按可见字段整理。",
        "案前独立预判与复盘对照（对应c5-06）": {
            **med_info,
            "案前主因预判维度": pred_answers.get("angle") or "未选",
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
            "21表验卷汇总": f"共核验 {len(audits)} 张原表（入链 {in_chain} 张，存疑 {doubt_cnt} 张）",
            "有效Excel图证清单": chart_list or ["无有效图证"],
            "附件提取与元信息": _format_attachments_for_prompt(attachment_summaries) or ["无绑定附件"],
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
    """Strip huge static `materialSnapshot` full text and map card IDs to concise Chinese titles."""
    card_titles = _load_ch6_card_titles()
    mat_snap = process.get("materialSnapshot") if isinstance(process.get("materialSnapshot"), dict) else {}
    for pkt in (mat_snap.get("packets") or []):
        if isinstance(pkt, dict):
            for c in (pkt.get("cards") or []):
                if isinstance(c, dict) and c.get("id") and c.get("title"):
                    card_titles[str(c["id"])] = str(c["title"])
    measure_titles = {}
    for m in (mat_snap.get("measures") or []):
        if isinstance(m, dict) and m.get("id"):
            measure_titles[str(m["id"])] = str(m.get("title") or m["id"])

    med = process.get("meditation") if isinstance(process.get("meditation"), dict) else {}
    med_notes = med.get("notes") if isinstance(med.get("notes"), dict) else {}
    med_info = _extract_server_meditation_info(
        server_progress,
        client_started=med.get("started"),
        client_sealed=med.get("sealed"),
    )
    srv_notes = med_info.pop("_sealedNotes", None) or {}

    # Four-color evidence (card titles + student notes ONLY, no static material dump!)
    evidence_raw = process.get("evidence") if isinstance(process.get("evidence"), dict) else {}
    four_color: Dict[str, Any] = {}
    for pid, plabel in CH6_PACKET_LABELS.items():
        ev = evidence_raw.get(pid) if isinstance(evidence_raw.get(pid), dict) else {}
        cids = ev.get("cards") if isinstance(ev.get("cards"), list) else []
        four_color[plabel] = {
            "核对材料卡": [f"{cid}·{card_titles.get(str(cid), str(cid))}" for cid in cids] or ["未勾选"],
            "学生取证笔记": _clip(ev.get("note"), 500) or "（主要填写在下方随关问题中）",
            "封存时间(北京时间)": format_beijing_time(ev.get("savedAt")) or "未封存",
        }

    chain_ans = process.get("chainAnswers") if isinstance(process.get("chainAnswers"), dict) else {}
    phenomenon_ans = {k: _clip(chain_ans.get(k), 600) for k in ("p1", "p2", "p3", "p4") if chain_ans.get(k)}
    essence_ans = {k: _clip(chain_ans.get(k), 600) for k in ("e1", "e2", "e3") if chain_ans.get(k)}
    methods_ans = {k: _clip(chain_ans.get(k), 600) for k in ("m1", "m2", "m3", "m4") if chain_ans.get(k)}
    value_ans = {k: _clip(chain_ans.get(k), 600) for k in ("v1", "v2", "v3") if chain_ans.get(k)}

    citations = process.get("citations") if isinstance(process.get("citations"), list) else []
    cit_summary = [
        {
            "标题": str(c.get("title") or ""),
            "来源": str(c.get("source") or ""),
            "说明": "学生自报外部学习通查规记录（非条文原文核验）" if c.get("selfReported") else _clip(c.get("text"), 200),
        }
        for c in citations[:6]
        if isinstance(c, dict)
    ]

    verdicts_raw = process.get("verdicts") if isinstance(process.get("verdicts"), dict) else {}
    verdicts_clean = {}
    for mid, vobj in verdicts_raw.items():
        if isinstance(vobj, dict):
            verdicts_clean[f"{mid}·{measure_titles.get(mid, mid)}"] = {
                "裁决档位": vobj.get("band") or "未选",
                "问题类别": vobj.get("category") or "未选",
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
            "四色卷宗核对记录": four_color,
            "现象层随关分析(p1-p4)": phenomenon_ans or {"说明": "未填写"},
            "查规与听证分析(e1-e3/m4)": {**essence_ans, **({"m4": methods_ans["m4"]} if "m4" in methods_ans else {})},
            "外部学习通查规记录": cit_summary or ["未记录"],
            "平台老猴子调用观测": ai_audit_summary["summaryText"],
        },
        "生命判决书与职业责任（对应c6-09）": {
            "30秒肃穆状态": "已完成30秒肃穆" if solemn.get("completed") else "未记录完成",
            "四档裁决与措施摘要": verdicts_clean or {"说明": "未填写"},
            "方法与价值随关分析(m1-m3/v1-v3)": {**{k: v for k, v in methods_ans.items() if k != "m4"}, **value_ans},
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
