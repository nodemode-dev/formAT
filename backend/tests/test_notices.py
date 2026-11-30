import importlib.util
import json
import sys

from conftest import REPO

SETUP = REPO / "setup"


def notices_module():
    sys.path.insert(0, str(SETUP))
    try:
        spec = importlib.util.spec_from_file_location("format_notices", SETUP / "notices.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    finally:
        sys.path.remove(str(SETUP))


def test_the_notices_cover_everything_that_ships():
    assert notices_module().check() == []


def test_the_check_names_a_crate_npm_package_and_python_package_without_a_notice(tmp_path, monkeypatch):
    notices = notices_module()
    kept = [s for s in notices._previous() if (s.kind, s.name) not in {("crate", "tauri"), ("npm", "@xterm/xterm"), ("python", "fastapi")}]
    out = tmp_path / "THIRD-PARTY-NOTICES.txt"
    out.write_text(notices.notices_texts.render(kept), encoding="utf-8")
    monkeypatch.setattr(notices, "OUT", str(out))
    problems = notices.check()
    assert any(p.startswith("crate tauri ") and p.endswith("ships but has no notice") for p in problems)
    assert "npm @xterm/xterm 6.0.0 ships but has no notice" in problems
    assert "python fastapi 0.141.1 is pinned but the notices list None" in problems


def test_the_check_names_a_notice_for_something_that_no_longer_ships(tmp_path, monkeypatch):
    notices = notices_module()
    stale = notices.Section("npm", "left-pad", "1.3.0", "WTFPL", "https://example.invalid", [], "")
    out = tmp_path / "THIRD-PARTY-NOTICES.txt"
    out.write_text(notices.notices_texts.render([*notices._previous(), stale]), encoding="utf-8")
    monkeypatch.setattr(notices, "OUT", str(out))
    assert notices.check() == ["npm left-pad 1.3.0 has a notice but no longer ships"]


def test_a_missing_notices_file_is_named(tmp_path, monkeypatch):
    notices = notices_module()
    monkeypatch.setattr(notices, "OUT", str(tmp_path / "none.txt"))
    problems = notices.check()
    assert len(problems) == 1 and problems[0].endswith("none.txt is missing")


def test_the_file_reads_back_with_every_section_and_its_texts():
    notices = notices_module()
    text = (REPO / "THIRD-PARTY-NOTICES.txt").read_text(encoding="utf-8")
    sections = notices.notices_texts.parse(text)
    heads = [line for line in text.split("\n") if notices.notices_texts.HEADER_LINE.match(line)]
    assert [f"{s.kind}: {s.name} {s.version}" for s in sections] == heads
    again = notices.notices_texts.parse(notices.notices_texts.render(sections))
    assert [(s.name, [(n, b.rstrip()) for n, b in s.files]) for s in again] == [(s.name, [(n, b.rstrip()) for n, b in s.files]) for s in sections]


def test_the_desktop_packages_the_freezer_and_the_lgpl_ffmpeg_have_notices_and_dev_packages_none():
    notices = notices_module()
    listed = {(s.kind, s.name): s for s in notices._previous()}
    for key in (("python", "playwright"), ("python", "faster-whisper"), ("python", "av"), ("python", "pywinpty"),
                ("runtime", "pyinstaller"), ("runtime", "python"), ("binary", "ffmpeg")):
        assert key in listed, key
    assert ("python", "pyinstaller") not in listed and ("python", "pytest") not in listed
    assert "GNU LESSER GENERAL PUBLIC LICENSE" in listed[("binary", "ffmpeg")].files[0][1]
    lock = json.loads((REPO / "frontend" / "package-lock.json").read_text(encoding="utf-8"))["packages"]
    assert not any(("npm", path.split("node_modules/")[-1]) in listed for path, meta in lock.items()
                   if path.startswith("node_modules/") and meta.get("dev"))


def test_the_optional_native_renderer_is_left_out():
    notices = notices_module()
    assert notices.WORKSPACES == (("src-tauri", ("format",)),)
    assert "native/format-render" in notices.notices_texts.INTRO


def test_every_section_carries_its_licence_text_or_says_why_not():
    for section in notices_module()._previous():
        assert section.files or section.note, f"{section.kind} {section.name} has neither licence text nor a note"


def test_crates_published_without_a_licence_file_carry_the_vendored_text_and_its_source():
    notices = notices_module()
    sections = {(s.kind, s.name, s.version): s for s in notices._previous()}
    assert not [k for k, s in sections.items() if s.note == notices.CRATE_NOTES["no-files"]]
    vendored = sorted(p.name for p in (REPO / "tools" / "licence_texts" / "crates").iterdir())
    assert vendored and all((REPO / "tools" / "licence_texts" / "crates" / v / "SOURCE.txt").is_file() for v in vendored)
    upstream = sections[("crate", "alloc-stdlib", "0.3.0")]
    assert "Redistribution and use" in upstream.files[0][1] and "https://github.com/dropbox/rust-alloc-no-stdlib/blob/" in upstream.note
    rebuilt = sections[("crate", "selectors", "0.38.0")]
    assert rebuilt.files[0][1].startswith("Mozilla Public License Version 2.0") and "reconstructed from the SPDX MPL-2.0" in rebuilt.note


def test_the_engine_serves_the_notices_as_text_without_the_window_key(bare):
    res = bare.get("/api/notices")
    assert res.status_code == 200 and res.headers["content-type"].startswith("text/plain")
    for line in ("runtime: python ", "python: fastapi 0.141.1", "npm: @xterm/xterm 6.0.0", "crate: tauri ", "binary: ffmpeg "):
        assert line in res.text


def test_a_build_without_the_notices_says_so(client, tmp_path, monkeypatch):
    from app.core import config

    monkeypatch.setattr(config, "notices_path", lambda: tmp_path / "none.txt")
    assert client.get("/api/notices").status_code == 404


def test_the_installers_and_the_frozen_engine_carry_the_notices():
    conf = json.loads((REPO / "src-tauri" / "tauri.conf.json").read_text(encoding="utf-8"))
    assert conf["bundle"]["resources"]["../THIRD-PARTY-NOTICES.txt"] == "THIRD-PARTY-NOTICES.txt"
    assert '--add-data "$FORMAT_ROOT/THIRD-PARTY-NOTICES.txt:."' in (SETUP / "freeze_backend").read_text(encoding="utf-8")
    assert '--add-data "%ROOT%\\THIRD-PARTY-NOTICES.txt;."' in (SETUP / "freeze_backend.bat").read_text(encoding="utf-8")


def test_the_ci_test_job_runs_the_check():
    ci = (REPO / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    test_job = ci.split("\n  test:\n", 1)[1].split("\n  window:\n", 1)[0]
    assert "python setup/notices.py --check" in test_job
