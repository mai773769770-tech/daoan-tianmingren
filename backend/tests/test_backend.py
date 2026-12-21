"""Comprehensive backend unit & integration test suite for Daoan Tianmingren Phase 1."""
from __future__ import annotations

import json
import os
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend import assessment_engine as engine
from backend.config import ROOT_DIR, Settings
from backend.main import create_app
from backend.models import AiAuditLog, AiSetting
from backend.security import default_student_password


@pytest.fixture()
def app_ctx(tmp_path: Path):
    db_path = tmp_path / "test_daoan.db"
    upload_dir = tmp_path / "uploads"
    settings = Settings(
        database_url=f"sqlite:///{db_path.as_posix()}",
        app_secret_key="unit-test-secret-key-2026",
        upload_dir=upload_dir,
        storage_backend="local",
        max_upload_bytes=2 * 1024 * 1024,  # 2MB in unit test for fast oversize check
        cookie_name="daoan_session",
        cookie_secure="auto",
        cookie_samesite="lax",
        session_ttl_seconds=3600,
        api_prefixes=["/api", "/daoan/api"],
        serve_static=True,
        auto_seed=True,
        deepseek_default_base_url="https://api.deepseek.com",
        deepseek_default_chat_model="deepseek-chat",
        deepseek_default_eval_model="deepseek-chat",
        oss_endpoint="",
        oss_bucket="",
        oss_prefix="daoan-uploads/",
    )
    app = create_app(settings)
    with TestClient(app) as client:
        yield app, client, settings


def _login_student(client: TestClient, account: str, name: str, password: str) -> dict:
    resp = client.post(
        "/api/auth/student/login",
        json={"account": account, "name": name, "password": password, "remember": True},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


def _login_staff(client: TestClient, account: str, password: str = "shuyuan2026") -> dict:
    resp = client.post(
        "/api/auth/staff/login",
        json={"account": account, "password": password, "remember": True},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


def _make_review(chapter_id: int, role: str, ratio: float, status: str = "submitted") -> dict:
    schema = engine.load_rubric_schema()
    return {
        "version": schema["version"],
        "status": status,
        "reflection": "个人核对与改进反思",
        "items": {
            i["id"]: {"score": i["max"] * ratio, "evidence": "作品第2页或过程原答"}
            for i in engine.items_for(chapter_id, role)
        },
    }


def test_assessment_engine_matches_js_contract():
    """Verify exact parity with tests/assessment.mjs."""
    S = engine.load_rubric_schema()
    assert sum(S["weights"].values()) == 100
    assert sum(c["weight"] for c in S["chapters"]) == 100
    assert sum(d["weight"] for d in S["dimensions"]) == 100
    assert (S["weights"]["ai"], S["weights"]["teacher"], S["weights"]["industry"], S["weights"]["self"]) == (40, 30, 15, 15)

    for ch in S["chapters"]:
        assert sum(i["max"] for i in ch["items"]) == 100
        assert sum(i["max"] for i in engine.items_for(ch["id"], "ai")) == 40
        assert sum(i["max"] for i in engine.items_for(ch["id"], "teacher")) == 60

    record = {
        "version": S["version"],
        "chapterId": 1,
        "reviews": {
            "ai": _make_review(1, "ai", 0.8),
            "teacher": _make_review(1, "teacher", 0.9),
            "industry": _make_review(1, "industry", 0.7),
            "self": _make_review(1, "self", 1.0),
        },
    }
    assert engine.chapter_result(1, record)["display"] == 84.5

    record["reviews"]["industry"]["items"]["c1-01"]["score"] = None
    assert engine.chapter_result(1, record)["total"] is None

    record["reviews"]["industry"]["items"]["c1-01"]["score"] = 0
    assert abs(engine.chapter_result(1, record)["roles"]["industry"]["value"] - 56.0) < 1e-9

    record["reviews"]["industry"]["items"]["c1-01"]["evidence"] = ""
    assert engine.chapter_result(1, record)["total"] is None

    assert engine.role_result(1, "teacher", {**_make_review(1, "teacher", 1.0), "version": "old"})["value"] is None
    assert engine.role_result(1, "teacher", _make_review(1, "teacher", 1.0, status="draft"))["value"] is None

    full = [
        {"version": S["version"], "chapterId": c["id"], "reviews": {r: _make_review(c["id"], r, 0.8) for r in engine.ROLES}}
        for c in S["chapters"]
    ]
    prof = engine.compute_profile(full)
    assert prof["courseDisplay"] == 80.0
    assert prof["indexDisplay"] == 80.0
    assert prof["coverage"] == 100
    assert all(d["display"] == 80.0 for d in prof["dimensions"])

    full[5]["reviews"]["ai"]["items"]["c6-09"]["score"] = None
    pending = engine.compute_profile(full)
    assert pending["course"] is None
    assert next(d for d in pending["dimensions"] if d["id"] == "values")["value"] is None
    assert pending["coverage"] == 80

    bad = _make_review(1, "self", 1.0)
    bad["items"]["c1-01"]["score"] = 13
    with pytest.raises(ValueError):
        engine.validate_review(1, "self", bad)
    with pytest.raises(ValueError):
        engine.validate_review(1, "peer", {})
    incomplete_self = _make_review(1, "self", 1.0)
    incomplete_self["items"]["c1-01"]["score"] = None
    with pytest.raises(ValueError):
        engine.validate_review(1, "self", incomplete_self)
    assert engine.score_level(89.999) == "B"
    assert engine.score_level(None) == "待评"


def test_dual_prefix_and_static_security(app_ctx):
    _app, client, _settings = app_ctx
    assert client.get("/api/health").json()["ok"] is True
    assert client.get("/daoan/api/health").json()["ok"] is True
    # Static security blocks dotfiles and backend source
    assert client.get("/.env.local").status_code == 404
    assert client.get("/%2eenv.local").status_code == 404
    assert client.get("/backend/config.py").status_code == 404
    # Static frontend & PDF Range support
    assert client.get("/platform-v2/student-login.html").status_code == 200
    assert client.get("/platform-v2/teacher-login.html").status_code == 200
    # Root and shorthand paths redirect cleanly to /platform-v2/* so relative links & assets never 404
    r_root = client.get("/", follow_redirects=False)
    assert r_root.status_code == 302 and r_root.headers["location"] == "/platform-v2/index.html"
    r_daoan = client.get("/daoan/", follow_redirects=False)
    assert r_daoan.status_code == 302 and r_daoan.headers["location"] == "/daoan/platform-v2/index.html"
    r_short = client.get("/teacher-login.html?force=1", follow_redirects=False)
    assert r_short.status_code == 302 and r_short.headers["location"] == "/platform-v2/teacher-login.html?force=1"
    pdf_resp = client.get("/platform-v2/assets/jtg-b05-2015.pdf", headers={"Range": "bytes=0-1023"})
    assert pdf_resp.status_code == 206
    assert pdf_resp.headers["content-range"].startswith("bytes 0-1023/")


def test_staff_login_tolerance_and_cross_portal_cookie_isolation(app_ctx):
    _app, client, _settings = app_ctx

    # Staff login tolerates lowercase, surrounding spaces, full-width account chars, and trailing space in password
    for acc, pwd, expected_acc, expected_role in [
        ("T202601", "shuyuan2026", "T202601", "teacher"),
        ("t202601", "shuyuan2026", "T202601", "teacher"),
        ("  t202601  ", " shuyuan2026 ", "T202601", "teacher"),
        ("Ｔ２０２６０１", "shuyuan2026", "T202601", "teacher"),
        ("e202608", "shuyuan2026", "E202608", "industry"),
    ]:
        r = client.post("/api/auth/staff/login", json={"account": acc, "password": pwd, "remember": True})
        assert r.status_code == 200, (acc, r.text)
        assert r.json()["user"]["account"] == expected_acc
        assert r.json()["user"]["role"] == expected_role

    # Cross-portal cookie isolation: start from fresh client, log in as student first, then teacher
    client.cookies.clear()
    stu_login = client.post(
        "/api/auth/student/login",
        headers={"X-Daoan-Portal": "student"},
        json={"account": "2023080412", "name": "陆青川", "password": default_student_password("2023080412")},
    )
    assert stu_login.status_code == 200

    # With only student cookie present, teacher portal /auth/me must NOT return student
    me_tea_before = client.get("/api/auth/me", headers={"X-Daoan-Portal": "teacher"}).json()
    assert me_tea_before["authenticated"] is False

    # Now log in as teacher in the SAME browser/cookie jar
    tea_login = client.post(
        "/api/auth/staff/login",
        headers={"X-Daoan-Portal": "teacher"},
        json={"account": "T202601", "password": "shuyuan2026"},
    )
    assert tea_login.status_code == 200

    # Both portals stay authenticated via their isolated cookies simultaneously!
    me_tea = client.get("/api/auth/me", headers={"X-Daoan-Portal": "teacher"}).json()
    assert me_tea["authenticated"] is True and me_tea["user"]["account"] == "T202601"
    me_stu = client.get("/api/auth/me", headers={"X-Daoan-Portal": "student"}).json()
    assert me_stu["authenticated"] is True and me_stu["user"]["account"] == "2023080412"

    # Logging out of student portal must NOT break teacher session cookie
    assert client.post("/api/auth/logout", headers={"X-Daoan-Portal": "student"}).status_code == 200
    assert client.get("/api/auth/me", headers={"X-Daoan-Portal": "student"}).json()["authenticated"] is False
    me_tea_after = client.get("/api/auth/me", headers={"X-Daoan-Portal": "teacher"}).json()
    assert me_tea_after["authenticated"] is True and me_tea_after["user"]["account"] == "T202601"


def test_three_role_auth_cookie_import_and_password_flows(app_ctx):
    _app, client, _settings = app_ctx

    # Student login requires all 3: account + name + password
    assert client.post("/api/auth/student/login", json={"account": "2023080412", "name": "错姓名", "password": default_student_password("2023080412")}).status_code == 401
    assert client.post("/api/auth/student/login", json={"account": "2023080412", "name": "陆青川", "password": "wrongpwd"}).status_code == 401
    assert client.post("/api/auth/student/login", json={"account": "T202601", "name": "陈明远", "password": "shuyuan2026"}).status_code == 401

    # Valid student login over plain HTTP must NOT force Secure cookie attribute
    resp = client.post("/api/auth/student/login", json={"account": "2023080403", "name": "沈知微", "password": default_student_password("2023080403")})
    assert resp.status_code == 200
    set_cookie = resp.headers.get("set-cookie", "")
    assert "HttpOnly" in set_cookie
    assert "; Secure" not in set_cookie
    assert resp.json()["user"]["mustChangePassword"] is True

    # Student changes password on first login
    stu_token = resp.json()["token"]
    stu_headers = {"Authorization": f"Bearer {stu_token}"}
    assert client.post("/api/auth/change-password", headers=stu_headers, json={"old_password": "wrong", "new_password": "NewPassword123"}).status_code == 400
    chg = client.post("/api/auth/change-password", headers=stu_headers, json={"old_password": default_student_password("2023080403"), "new_password": "NewPassword123"})
    assert chg.status_code == 200
    assert chg.json()["user"]["mustChangePassword"] is False

    # Student gets 403 on admin & AI settings endpoints
    assert client.get("/api/admin/students", headers=stu_headers).status_code == 403
    assert client.post("/api/admin/students/import", headers=stu_headers, json={"csv_text": "20269999,测试"}).status_code == 403
    assert client.get("/api/settings/ai", headers=stu_headers).status_code == 403

    # Industry mentor login & RBAC (sees all students, 403 on student admin & AI settings)
    ind = _login_staff(client, "E202608")
    ind_headers = {"Authorization": f"Bearer {ind['token']}"}
    assert ind["user"]["role"] == "industry"
    assert client.get("/api/students", headers=ind_headers).status_code == 200
    assert len(client.get("/api/students", headers=ind_headers).json()["students"]) >= 6
    assert client.get("/api/admin/students", headers=ind_headers).status_code == 403
    assert client.post("/api/admin/students", headers=ind_headers, json={"account": "20260001", "name": "无权"}).status_code == 403
    assert client.get("/api/settings/ai", headers=ind_headers).status_code == 403
    assert client.put("/api/settings/ai", headers=ind_headers, json={"enabled": False}).status_code == 403

    # Teacher login: single add, bulk import (including short account padded to 6), reset password
    tea = _login_staff(client, "T202601")
    tea_headers = {"Authorization": f"Bearer {tea['token']}"}
    # HTTPS proxy header should emit Secure cookie
    https_resp = client.post(
        "/daoan/api/auth/staff/login",
        headers={"X-Forwarded-Proto": "https"},
        json={"account": "T202601", "password": "shuyuan2026"},
    )
    assert https_resp.status_code == 200
    assert "Secure" in https_resp.headers.get("set-cookie", "")

    imp = client.post(
        "/api/admin/students/import",
        headers=tea_headers,
        json={"csv_text": "学号,姓名\n20268801,林新羽\nS009,短号生\n2023080412,重复学生\n无效行只有一列"},
    )
    assert imp.status_code == 200
    imp_data = imp.json()
    assert imp_data["createdCount"] == 2
    assert imp_data["skippedCount"] == 1
    assert imp_data["errorCount"] == 1
    created_map = {x["account"]: x["initialPassword"] for x in imp_data["created"]}
    assert created_map["20268801"] == "268801"
    assert created_map["S009"] == "00S009"

    # Imported student logs in with default initial password
    new_stu = _login_student(client, "20268801", "林新羽", "268801")
    assert new_stu["user"]["mustChangePassword"] is True

    # Industry mentor immediately sees newly imported student (NO class filtering)
    all_for_ind = {s["account"] for s in client.get("/api/students", headers=ind_headers).json()["students"]}
    assert "20268801" in all_for_ind
    assert "S009" in all_for_ind

    # Teacher resets student password
    rst = client.post("/api/admin/students/2023080403/reset-password", headers=tea_headers, json={})
    assert rst.status_code == 200
    assert rst.json()["resetPassword"] == default_student_password("2023080403")
    # Old password fails, reset password succeeds with mustChangePassword=True
    assert client.post("/api/auth/student/login", json={"account": "2023080403", "name": "沈知微", "password": "NewPassword123"}).status_code == 401
    relogin = _login_student(client, "2023080403", "沈知微", default_student_password("2023080403"))
    assert relogin["user"]["mustChangePassword"] is True


def test_progress_reading_monotonic_and_file_upload_rbac(app_ctx):
    _app, client, _settings = app_ctx
    stu1 = _login_student(client, "2023080412", "陆青川", default_student_password("2023080412"))
    stu2 = _login_student(client, "2023080419", "周牧野", default_student_password("2023080419"))
    tea = _login_staff(client, "T202601")
    ind = _login_staff(client, "E202608")

    h1 = {"Authorization": f"Bearer {stu1['token']}"}
    h2 = {"Authorization": f"Bearer {stu2['token']}"}
    ht = {"Authorization": f"Bearer {tea['token']}"}
    hi = {"Authorization": f"Bearer {ind['token']}"}

    # Chapter progress save & isolation
    put_p = client.put(
        "/api/progress/4",
        headers=h1,
        json={"gate_data": {"passed": True}, "snapshot": {"site": {"location": "重庆两路口信号交叉口"}}},
    )
    assert put_p.status_code == 200
    assert client.get("/api/progress/4", headers=h1).json()["progress"]["snapshot"]["site"]["location"] == "重庆两路口信号交叉口"
    assert client.get("/api/progress/4?student_account=2023080412", headers=h2).status_code == 403
    assert client.get("/api/progress/4?student_account=2023080412", headers=ht).status_code == 200

    # Ch4 JTG B05-2015 monotonic reading accumulation
    r1 = client.post("/api/reading/ch4/heartbeat", headers=h1, json={"delta_seconds": 120}).json()["reading"]
    assert r1["accumulatedSeconds"] == 120
    # Client trying to roll back to 10s must be ignored
    r2 = client.post("/api/reading/ch4/heartbeat", headers=h1, json={"delta_seconds": 0, "client_total_seconds": 10}).json()["reading"]
    assert r2["accumulatedSeconds"] == 120
    # Confirm before 300s rejected
    assert client.post("/api/reading/ch4/confirm", headers=h1, json={}).status_code == 400
    # Accumulate past 300s (each call capped at 120s)
    client.post("/api/reading/ch4/heartbeat", headers=h1, json={"delta_seconds": 120})
    r3 = client.post("/api/reading/ch4/heartbeat", headers=h1, json={"delta_seconds": 80}).json()["reading"]
    assert r3["accumulatedSeconds"] == 320
    conf = client.post("/api/reading/ch4/confirm", headers=h1, json={})
    assert conf.status_code == 200
    assert conf.json()["reading"]["completed"] is True

    # File upload validation & role-authenticated download
    bad_ext = client.post(
        "/api/files/upload",
        headers=h1,
        data={"chapter_id": "4", "kind": "report"},
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400

    too_big = client.post(
        "/api/files/upload",
        headers=h1,
        data={"chapter_id": "4", "kind": "report"},
        files={"file": ("huge.pdf", b"0" * (2 * 1024 * 1024 + 10), "application/pdf")},
    )
    assert too_big.status_code == 413

    payload_bytes = b"%PDF-1.4\nDaoan Ch4 Report Content\n"
    up = client.post(
        "/api/files/upload",
        headers=h1,
        data={"chapter_id": "4", "kind": "report"},
        files={"file": ("两路口诊断报告.pdf", payload_bytes, "application/pdf")},
    )
    assert up.status_code == 200
    fmeta = up.json()["file"]
    assert fmeta["size"] == len(payload_bytes)
    assert len(fmeta["sha256"]) == 64

    # Owner, teacher, and industry can download; another student gets 403
    assert client.get(fmeta["downloadUrl"], headers=h1).content == payload_bytes
    assert client.get(fmeta["downloadUrl"], headers=ht).content == payload_bytes
    assert client.get(fmeta["downloadUrl"], headers=hi).content == payload_bytes
    assert client.get(fmeta["downloadUrl"], headers=h2).status_code == 403


def test_submissions_four_seat_assessments_and_portraits(app_ctx):
    _app, client, _settings = app_ctx
    stu = _login_student(client, "2023080412", "陆青川", default_student_password("2023080412"))
    tea = _login_staff(client, "T202601")
    ind = _login_staff(client, "E202608")
    hs = {"Authorization": f"Bearer {stu['token']}"}
    ht = {"Authorization": f"Bearer {tea['token']}"}
    hi = {"Authorization": f"Bearer {ind['token']}"}

    # Upload file & create submission for Chapter 1
    up = client.post(
        "/api/files/upload",
        headers=hs,
        data={"chapter_id": "1", "kind": "report"},
        files={"file": ("ch1-report.pdf", b"%PDF-1.4 report", "application/pdf")},
    )
    fid = up.json()["file"]["id"]
    sub_resp = client.post(
        "/api/submissions",
        headers=hs,
        json={
            "chapter_id": 1,
            "chapter_title": "卷一 · 五洲观澜",
            "process_snapshot": {"gate": {"passed": True, "attempts": 1}, "notes": {"what": "德国高龄行人风险"}},
            "file_ids": [fid],
        },
    )
    assert sub_resp.status_code == 200
    sub_id = sub_resp.json()["submission"]["id"]
    assert sub_resp.json()["submission"]["version"] == 1
    assert len(sub_resp.json()["submission"]["files"]) == 1

    # Self seat: student saves draft, then submits (locked permanently!)
    assert client.put(f"/api/assessments/{sub_id}/seat/self", headers=hs, json=_make_review(1, "self", 0.7, status="draft")).status_code == 200
    assert client.put(f"/api/assessments/{sub_id}/seat/self", headers=hs, json=_make_review(1, "self", 1.0, status="submitted")).status_code == 200
    # Locked after submission -> 409
    assert client.put(f"/api/assessments/{sub_id}/seat/self", headers=hs, json=_make_review(1, "self", 0.5, status="submitted")).status_code == 409
    # Student cannot write teacher or industry seats -> 403
    assert client.put(f"/api/assessments/{sub_id}/seat/teacher", headers=hs, json=_make_review(1, "teacher", 0.9)).status_code == 403
    assert client.put(f"/api/assessments/{sub_id}/seat/industry", headers=hs, json=_make_review(1, "industry", 0.8)).status_code == 403

    # Teacher writes teacher seat (twice to verify revision history), cannot write industry seat
    assert client.put(f"/api/assessments/{sub_id}/seat/industry", headers=ht, json=_make_review(1, "industry", 0.7)).status_code == 403
    assert client.put(f"/api/assessments/{sub_id}/seat/teacher", headers=ht, json=_make_review(1, "teacher", 0.8)).status_code == 200
    t_rev2 = client.put(f"/api/assessments/{sub_id}/seat/teacher", headers=ht, json=_make_review(1, "teacher", 0.9))
    assert t_rev2.status_code == 200
    assert len(t_rev2.json()["record"]["history"]) >= 1

    # Industry mentor writes industry seat, cannot write teacher seat, does not overwrite teacher seat
    assert client.put(f"/api/assessments/{sub_id}/seat/teacher", headers=hi, json=_make_review(1, "teacher", 0.5)).status_code == 403
    ind_save = client.put(f"/api/assessments/{sub_id}/seat/industry", headers=hi, json=_make_review(1, "industry", 0.7))
    assert ind_save.status_code == 200
    rec_after_ind = ind_save.json()["record"]
    assert rec_after_ind["reviews"]["teacher"]["items"]["c1-01"]["score"] == pytest.approx(10.8)
    assert rec_after_ind["reviews"]["self"]["items"]["c1-01"]["score"] == pytest.approx(12.0)
    # AI seat not yet evaluated -> chapter total remains None (pending)
    assert rec_after_ind["computed"]["total"] is None

    # Portrait endpoints reflect live server calculation
    me_portrait = client.get("/api/portraits/me", headers=hs).json()
    assert me_portrait["profile"]["course"] is None
    assert 1 in me_portrait["submittedChapters"]
    overview = client.get("/api/portraits/overview", headers=hi).json()
    assert overview["totalStudents"] >= 6
    assert overview["pendingSubmissions"] >= 1


def test_deepseek_settings_encryption_masking_hot_refresh_and_ai_locks(app_ctx):
    app, client, _settings = app_ctx
    tea = _login_staff(client, "T202601")
    stu = _login_student(client, "2023080412", "陆青川", default_student_password("2023080412"))
    ht = {"Authorization": f"Bearer {tea['token']}"}
    hs = {"Authorization": f"Bearer {stu['token']}"}

    fake_key = "-".join(["sk", "test", "secret", "value", "7981"])

    # Save encrypted key via teacher API
    with patch("backend.ai_service.load_env_deepseek_key", return_value=""):
        save_resp = client.put(
            "/api/settings/ai",
            headers=ht,
            json={
                "enabled": True,
                "base_url": "https://api.deepseek.com",
                "api_key": fake_key,
                "chat_model": "deepseek-chat",
                "eval_model": "deepseek-chat",
            },
        )
        assert save_resp.status_code == 200
        s_data = save_resp.json()["settings"]
        assert s_data["configured"] is True
        assert s_data["maskedKey"] == "sk-****7981"
        assert fake_key not in json.dumps(s_data)

        # Verify DB stores ciphertext, NOT plaintext
        with app.state.session_factory() as db:
            row = db.get(AiSetting, 1)
            assert row is not None and row.encrypted_api_key
            assert fake_key not in row.encrypted_api_key

        # Saving with blank api_key must preserve existing key
        keep_resp = client.put(
            "/api/settings/ai",
            headers=ht,
            json={"enabled": True, "api_key": "", "chat_model": "deepseek-reasoner"},
        )
        assert keep_resp.status_code == 200
        assert keep_resp.json()["settings"]["maskedKey"] == "sk-****7981"
        assert keep_resp.json()["settings"]["chatModel"] == "deepseek-reasoner"

        # Status reflects hot-refreshed model without leaking key
        st_resp = client.get("/api/ai/status").json()
        assert st_resp["configured"] is True
        assert st_resp["model"] == "deepseek-reasoner"
        assert fake_key not in json.dumps(st_resp)

        # Test connectivity with mocked upstream
        with patch("backend.ai_service.call_deepseek_chat", return_value=("连通正常", "deepseek-reasoner", None)):
            tst = client.post("/api/settings/ai/test", headers=ht, json={})
            assert tst.status_code == 200
            assert tst.json()["ok"] is True
            assert fake_key not in tst.text

        # Clear DB key -> falls back to env key
        with patch("backend.ai_service.load_env_deepseek_key", return_value="-".join(["sk", "env", "fallback", "1234"])):
            clr = client.put("/api/settings/ai", headers=ht, json={"clear_api_key": True})
            assert clr.status_code == 200
            assert clr.json()["settings"]["keySource"] == "env"
            assert clr.json()["settings"]["maskedKey"] == "sk-****1234"

    # AI boundary locks: noAiActive, gateLocked, AND server-side meditation lock -> 403
    with patch("backend.routers.ai.call_deepseek_chat") as mock_call:
        assert client.post("/api/ai/invoke", headers=hs, json={"message": "hi", "noAiActive": True}).status_code == 403
        assert client.post("/api/ai/invoke", headers=hs, json={"message": "hi", "gateLocked": True}).status_code == 403

        # Set server-side meditation lock in chapter_progress; even if client sends noAiActive=False -> 403!
        client.put("/api/progress/1", headers=hs, json={"meditation_data": {"noAiActive": True, "started": 1000, "sealed": None}})
        assert client.post("/api/ai/invoke", headers=hs, json={"message": "bypass attempt", "noAiActive": False}).status_code == 403
        mock_call.assert_not_called()

        # Verify audit logs recorded blocks
        with app.state.session_factory() as db:
            logs = db.query(AiAuditLog).filter(AiAuditLog.status_code == 403).all()
            assert len(logs) >= 3


def test_ai_evaluate_persists_seat_and_rescores_deterministically(app_ctx):
    _app, client, _settings = app_ctx
    stu = _login_student(client, "2023080412", "陆青川", default_student_password("2023080412"))
    tea = _login_staff(client, "T202601")
    hs = {"Authorization": f"Bearer {stu['token']}"}
    ht = {"Authorization": f"Bearer {tea['token']}"}

    # Prepare Ch4 submission with valid reading < 300s (so server forces c4-07 = 0 even if model guesses 2)
    client.post("/api/reading/ch4/heartbeat", headers=hs, json={"delta_seconds": 60})
    bank_text = (ROOT_DIR / "platform-v2" / "qualification-data.js").read_text(encoding="utf-8")
    qbank = json.loads(bank_text.split("window.DAOAN_QUALIFICATION_DATA = ", 1)[1].strip().rstrip(";"))
    ch4_qs = qbank["chapters"]["4"]["questions"]
    full_correct_answers = {q["id"]: q["answer"] for q in ch4_qs}

    sub = client.post(
        "/api/submissions",
        headers=hs,
        json={
            "chapter_id": 4,
            "process_snapshot": {
                "qualification": {
                    "version": "qualification-20261216-1",
                    "attempts": [{"answers": full_correct_answers, "score": 5}],
                },
                "site": {"location": "两路口交叉口"},
            },
        },
    ).json()["submission"]

    schema = engine.load_rubric_schema()
    ch4_process_items = [i for i in schema["chapters"][3]["items"] if i["block"] == "process"]
    fake_model_reply = json.dumps(
        {
            "items": {
                i["id"]: {"score": 2 if i["id"] == "c4-07" else 0, "evidence": "模型评估依据"}
                for i in ch4_process_items
            }
        },
        ensure_ascii=False,
    )

    with patch("backend.ai_service.load_env_deepseek_key", return_value="-".join(["sk", "eval", "test", "9999"])):
        # Invalid model JSON -> 502 and MUST NOT persist any AI assessment
        with patch("backend.routers.ai.call_deepseek_chat", return_value=("not-json", "deepseek-chat", None)):
            bad_eval = client.post(
                "/api/ai/evaluate",
                headers=ht,
                json={"version": schema["version"], "chapterId": 4, "submissionId": sub["id"]},
            )
            assert bad_eval.status_code == 502
            check_empty = client.get(f"/api/assessments?submission_id={sub['id']}", headers=ht).json()["records"][0]
            assert "ai" not in check_empty["reviews"]

        # Valid model JSON -> server overrides c4-06 (gate=10) and c4-07 (reading=0) and persists AI seat
        with patch("backend.routers.ai.call_deepseek_chat", return_value=(fake_model_reply, "deepseek-chat", None)):
            ok_eval = client.post(
                "/api/ai/evaluate",
                headers=ht,
                json={"version": schema["version"], "chapterId": 4, "submissionId": sub["id"], "supplement": "补充摘录"},
            )
            assert ok_eval.status_code == 200
            data = ok_eval.json()
            assert data["items"]["c4-06"]["score"] == 10.0  # deterministically rescored from 5/5 answers
            assert data["items"]["c4-07"]["score"] == 0.0   # deterministically overridden from server reading (<300s)
            assert data["record"]["reviews"]["ai"]["status"] == "submitted"
            assert data["record"]["reviews"]["ai"]["model"] == "deepseek-chat"
