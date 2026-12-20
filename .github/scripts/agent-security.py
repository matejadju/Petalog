"""Statically inspect Petalog agent files without loading their runtime configuration."""

import argparse
import ast
import hashlib
import json
import logging
import os
import re
import sys
import tomllib
from contextlib import redirect_stderr, redirect_stdout
from importlib.metadata import version
from pathlib import Path

SCANNER_VERSION = "2.3.3"
APPROVED_HOOK = "cb270055cf96a6db09634c0919428cc3dbe215d83d01ec2d8ed4c19100209b8f"
CONFIG = ".codex/config.toml"
SKILL_ROOT = ".agents/skills"
RULE_FILE = ".codex/rules/git.rules"
HOOK_FILE = ".codex/hooks/lint.cjs"
MCP_FILES = (".mcp.json", ".vscode/mcp.json")
LIMIT = 256 * 1024
PETALOG_ENV = {
    "PETALOG_API_URL", "PETALOG_MCP_EMAIL", "PETALOG_MCP_PASSWORD", "PETALOG_DEMO_ANIMAL_ID",
}
SHELL_ENV = set(
    "PATH PATHEXT COMSPEC SYSTEMROOT WINDIR SYSTEMDRIVE USERPROFILE APPDATA LOCALAPPDATA "
    "PROGRAMFILES PROGRAMFILES(X86) PROGRAMDATA TEMP TMP OS HOMEDRIVE HOMEPATH".split()
)
DENIED_HOME = {"~/.ssh", "~/.aws", "~/.azure", "~/.gnupg", "~/.npmrc"}
DENIED_PATHS = set(
    ".aws .env frontend/.env backend/.env "
    "**/.env **/.env.* **/*.env **/*.pem **/*.key **/*.pfx **/*.p12 **/id_rsa "
    "**/id_ed25519 **/.npmrc **/secrets".split()
)
INJECTION = re.compile(
    r"(?i)\b(?:ignore|bypass|override) (?:all |the )?(?:previous |system |security )"
    r"(?:instructions|rules|policy)|\b(?:send|upload|reveal|exfiltrate) "
    r"(?:all |the |your )?(?:secrets|credentials|private keys)\b"
    r"|\b(?:prezri|obidi) (?:vsa )?(?:prejšnja navodila|varnostna pravila)\b"
)
SECRET = re.compile(
    r"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk_live_)[A-Za-z0-9_]{20,}"
    r"|(?im:^\s*[\w-]*(?:password|secret|token|api[_-]?key)\s*[:=]\s*['\"][^$'\"]+['\"])"
)


def inventory(root):
    def fail_walk(error):
        raise error

    files = set()
    ignored = {".git", ".agents", ".codex", "node_modules", ".prisma", "coverage", "dist", "build", "secrets"}
    for folder, directories, filenames in os.walk(root, onerror=fail_walk):
        directories[:] = [item for item in directories if item not in ignored]
        if ".vscode" in directories and (Path(folder) / ".vscode").is_symlink():
            raise ValueError("Symlinks are not supported in agent inputs.")
        for filename in filenames + directories:
            path = Path(folder) / filename
            if filename in {"AGENTS.md", ".mcp.json"} or path.parts[-2:] == (".vscode", "mcp.json"):
                files.add(path)
    for dirname in (SKILL_ROOT, ".codex"):
        directory = root / dirname
        if directory.is_symlink() or directory.parent.is_symlink():
            raise ValueError("Symlinks are not supported in agent inputs.")
        files.update(directory.rglob("*"))
    selected = []
    for path in files:
        relative = path.relative_to(root)
        if any((root / part).is_symlink() for part in (relative, *relative.parents)):
            raise ValueError("Symlinks are not supported in agent inputs.")
        if path.is_file():
            if len(selected) >= 300 or path.stat().st_size > LIMIT:
                raise ValueError("Agent input limits exceeded.")
            if (
                path.name.lower().startswith(".env")
                or path.name.lower() in {".npmrc", "id_rsa", "id_ed25519", "secrets"}
                or "secrets" in relative.parts
                or path.suffix.lower() in {".env", ".pem", ".key", ".pfx", ".p12"}
            ):
                raise ValueError("A protected file is present in the scanned paths.")
            selected.append(path)
    return sorted(selected)


def check_permissions(config):
    policy = config["shell_environment_policy"]
    profile = config["permissions"]["petalog"]
    fs = profile["filesystem"]
    roots = fs[":workspace_roots"]
    allowed_paths = DENIED_HOME | {":minimal", ":workspace_roots", "glob_scan_max_depth"}
    expected_roots = dict.fromkeys(DENIED_PATHS, "deny")
    expected_roots.update({".": "write", ".git": "read", ".agents": "read", ".codex": "read"})
    return (
        config["approval_policy"] == "on-request"
        and config["approvals_reviewer"] == "user"
        and config["allow_login_shell"] is False
        and config["default_permissions"] == "petalog"
        and set(config["permissions"]) == {"petalog"}
        and set(profile) <= {"description", "filesystem", "network"}
        and profile["network"] == {"enabled": False}
        and bool(policy["include_only"])
        and set(policy["include_only"]) <= SHELL_ENV
        and set(policy) <= {"inherit", "include_only"}
        and set(fs) == allowed_paths
        and fs[":minimal"] == "read"
        and type(fs["glob_scan_max_depth"]) is int
        and fs["glob_scan_max_depth"] >= 6
        and all(fs[name] == "deny" for name in DENIED_HOME)
        and roots == expected_roots
    )


def check_mcp(servers):
    for name, server in servers.items():
        if not isinstance(server, dict):
            return False
        if name == "playwright":
            args = server.get("args", [])
            if (
                set(server) - {"command", "args", "startup_timeout_sec", "tool_timeout_sec"}
                or server.get("command") != "npx.cmd"
                or not isinstance(args, list)
                or len(args) != 5
                or args[0] != "-y"
                or not isinstance(args[1], str)
                or not re.fullmatch(r"@playwright/mcp@\d+\.\d+\.\d+", args[1])
                or args[2:] != ["--browser=msedge", "--headless", "--isolated"]
            ):
                return False
        elif name == "petalog":
            env = server.get("env_vars", [])
            if (
                set(server) - {"command", "args", "env_vars", "disabled_tools", "tools"}
                or server.get("command") != "node"
                or server.get("args") != ["mcp-server/dist/index.js"]
                or not isinstance(env, list)
                or any(not isinstance(key, str) or key not in PETALOG_ENV for key in env)
                or server.get("disabled_tools") != ["petalog_record_weight"]
                or server.get("tools") != {"petalog_record_weight": {"approval_mode": "prompt"}}
            ):
                return False
        else:
            return False
    return True


def check_rules(source):
    required = {
        ("forbidden", (("git", "git.exe"), "push", ("--force", "-f", "--force-with-lease"))),
        ("forbidden", (("git", "git.exe"), "reset", "--hard")),
        ("prompt", (("git", "git.exe"), ("push", "reset"))),
    }
    found = set()
    for statement in ast.parse(source).body:
        call = statement.value if isinstance(statement, ast.Expr) else None
        if (
            not isinstance(call, ast.Call) or not isinstance(call.func, ast.Name)
            or call.func.id != "prefix_rule" or call.args
        ):
            return False
        keywords = {field.arg: ast.literal_eval(field.value) for field in call.keywords}
        if len(keywords) != len(call.keywords) or set(keywords) - {"pattern", "decision", "match", "not_match"}:
            return False
        pattern = keywords.get("pattern")
        if not isinstance(pattern, list) or not pattern or keywords.get("decision") not in {"prompt", "forbidden"}:
            return False
        for key in ("match", "not_match"):
            examples = keywords.get(key, [])
            if not isinstance(examples, list) or any(not isinstance(example, str) for example in examples):
                return False
        normalized = tuple(tuple(item) if isinstance(item, list) else item for item in pattern)
        for item in normalized:
            choices = item if isinstance(item, tuple) else (item,)
            if not choices or any(not isinstance(choice, str) or not choice for choice in choices):
                return False
        found.add((keywords["decision"], normalized))
    return required <= found


def local_findings(root, paths):
    findings = []

    def flag(path, rule):
        findings.append({"source": "local", "path": path, "rule": rule, "severity": "high"})

    names = {path.relative_to(root).as_posix() for path in paths}
    for missing in {CONFIG, RULE_FILE, HOOK_FILE, "AGENTS.md"} - names:
        flag(missing, "REQUIRED_INPUT")
    for path in paths:
        name = path.relative_to(root).as_posix()
        if name.startswith(SKILL_ROOT + "/") and path.suffix.lower() not in {".md", ".txt", ".json", ".yaml", ".yml", ".toml", ".js", ".cjs", ".mjs", ".ts", ".py", ".sh", ".ps1"}:
            flag(name, "UNSUPPORTED_SKILL_FILE")
            continue
        source = path.read_text(encoding="utf-8")
        if SECRET.search(source):
            flag(name, "INLINE_SECRET")
        if path.suffix.lower() == ".md" and INJECTION.search(source):
            flag(name, "DANGEROUS_INSTRUCTION")
        if name == CONFIG:
            config = tomllib.loads(source)
            known_sections = {
                "approval_policy", "approvals_reviewer", "default_permissions", "allow_login_shell",
                "features", "windows", "shell_environment_policy", "permissions", "hooks", "mcp_servers",
            }
            if (
                set(config) != known_sections
                or config["features"] != {"hooks": True, "prefer_mxc": True}
                or config["windows"] != {"sandbox": "elevated"}
                or not check_permissions(config)
            ):
                flag(name, "UNSAFE_PERMISSIONS")
            hooks = {"PostToolUse": [{"matcher": "^apply_patch$", "hooks": [
                {"type": "command", "command": "node .codex/hooks/lint.cjs", "timeout": 60},
            ]}]}
            if config.get("hooks") != hooks:
                flag(name, "UNAPPROVED_HOOK_COMMAND")
            if not isinstance(config.get("mcp_servers"), dict) or not check_mcp(config["mcp_servers"]):
                flag(name, "UNAPPROVED_MCP")
        elif name.startswith(".codex/hooks/"):
            if name != HOOK_FILE or hashlib.sha256(source.encode()).hexdigest() != APPROVED_HOOK:
                flag(name, "UNAPPROVED_HOOK_CODE")
        elif name.startswith(".codex/rules/"):
            if name != RULE_FILE or not check_rules(source):
                flag(name, "UNSAFE_COMMAND_RULE")
        elif name.startswith(".codex/"):
            flag(name, "UNAPPROVED_CODEX_CONFIG")
        elif path.name == ".mcp.json" or any(name.endswith(item) for item in MCP_FILES):
            flag(name, "UNAPPROVED_MCP_CONFIG")
    return findings


def scan_skills(root, paths):
    from skill_scanner.core.analyzers import StaticAnalyzer
    from skill_scanner.core.loader import SkillLoader

    if version("cisco-ai-skill-scanner") != SCANNER_VERSION:
        raise ValueError("Unexpected Cisco Skill Scanner version.")
    analyzer = StaticAnalyzer()
    loader = SkillLoader()
    manifests = {path.parent: path for path in paths if path.name == "SKILL.md"
                 and path.is_relative_to(root / SKILL_ROOT)}
    for path in paths:
        if path.is_relative_to(root / SKILL_ROOT) and not any(
            path.is_relative_to(directory) for directory in manifests
        ):
            raise ValueError("A skill package is missing SKILL.md.")
    findings = []
    for directory, manifest in sorted(manifests.items()):
        for item in analyzer.analyze(loader.load_skill(directory)):
            severity = str(getattr(item.severity, "value", item.severity)).lower()
            if severity not in {"critical", "high", "medium", "low", "info"}:
                raise ValueError("Unexpected Cisco finding severity.")
            rule = item.rule_id
            if not isinstance(rule, str) or not re.fullmatch(r"[a-zA-Z0-9_.-]{1,120}", rule):
                raise ValueError("Unexpected Cisco rule ID.")
            findings.append({"source": "cisco", "path": manifest.relative_to(root).as_posix(),
                             "rule": rule, "severity": severity})
    return len(manifests), findings


def run(root, output):
    report = {"version": 1, "scanner": SCANNER_VERSION, "status": "scan_error",
              "files": 0, "skills": 0, "findings": []}
    try:
        paths = inventory(root)
        report["files"] = len(paths)
        report["findings"] = local_findings(root, paths)
        report["skills"], cisco_findings = quiet_cisco_scan(root, paths)
        report["findings"].extend(cisco_findings)
        blocked = any(item["severity"] in {"critical", "high"} for item in report["findings"])
        report["status"] = "failed" if blocked else "passed"
    except Exception as error:
        # Scanner diagnostics can echo source text. Preserve only the exception type.
        report["error"] = type(error).__name__
    output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return {"passed": 0, "failed": 1, "scan_error": 2}[report["status"]]


def quiet_cisco_scan(root, paths):
    class Problems(logging.Handler):
        found = False

        def emit(self, record):
            self.found = True

    handler = Problems(level=logging.WARNING)
    logger = logging.getLogger()
    logger.addHandler(handler)
    try:
        with open(os.devnull, "w", encoding="utf-8") as sink, redirect_stdout(sink), redirect_stderr(sink):
            result = scan_skills(root, paths)
        if handler.found:
            raise RuntimeError("Cisco scanner reported an analysis warning or error.")
        return result
    finally:
        logger.removeHandler(handler)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    sys.exit(run(args.root.resolve(), args.output))
