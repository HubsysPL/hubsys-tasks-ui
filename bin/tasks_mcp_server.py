#!/usr/bin/env python3
"""
Hubsys Tasks MCP Server — Model Context Protocol
Exposes the `tasks` system as MCP tools for AI agents.

Reads & writes: configured PostgreSQL (or SQLite) via the `tasks` CLI subprocess
                (single source of truth + audit).
Transport: StdIO — started by Claude Desktop, opencode, Antigravity, Cursor, etc.

Usage in ~/.mcp.json or .vscode/mcp.json:
    {
        "mcpServers": {
            "tasks": {
                "command": "python3",
                "args": ["/path/to/tasks_mcp_server.py"]
            }
        }
    }
"""

import asyncio
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

from mcp.server import Server
from mcp.server.stdio import stdio_server
from mcp_types import CallToolResult, ListToolsResult, TextContent, Tool

TASKS_BIN = (
    os.environ.get("TASKS_BIN")
    or shutil.which("tasks")
    or str(Path(__file__).resolve().parent / "tasks")
)
def _sanitize_agent_name(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    cleaned = "".join(ch if (ch.isalnum() or ch in "._:@/-") else "-" for ch in raw.strip()).strip("-")
    if not cleaned or cleaned.lower() in {"unknown", "mcp:unknown", "agent:unknown", "anonymous"}:
        return None
    return cleaned[:64]


def resolve_agent_name(ctx: Any = None) -> str:
    env_agent = _sanitize_agent_name(os.environ.get("TASKS_AGENT_NAME"))
    if env_agent:
        return env_agent

    mcp_client = _sanitize_agent_name(os.environ.get("MCP_CLIENT"))
    if mcp_client:
        return mcp_client if ":" in mcp_client else f"mcp:{mcp_client}"

    # Extract clientInfo.name from the MCP initialize handshake when available
    try:
        client_params = getattr(getattr(ctx, "session", None), "client_params", None)
        client_info = getattr(client_params, "clientInfo", None)
        client_name = _sanitize_agent_name(getattr(client_info, "name", None))
        if client_name:
            return client_name if ":" in client_name else f"mcp:{client_name}"
    except Exception:
        pass

    user = _sanitize_agent_name(os.environ.get("USER") or os.environ.get("LOGNAME"))
    return f"mcp:stdio-{user}" if user else "mcp:stdio"


_ACTIVE_AGENT_NAME: str = resolve_agent_name()


def run_tasks(args: List[str], timeout: int = 15) -> Dict[str, Any]:
    cmd = [TASKS_BIN] + list(args)
    env = os.environ.copy()
    env["TASKS_AGENT_NAME"] = _ACTIVE_AGENT_NAME
    try:
        result = subprocess.run(
            cmd, capture_output=True, text=True, timeout=timeout, check=False, env=env
        )
        return {
            "ok": result.returncode == 0,
            "returncode": result.returncode,
            "stdout": result.stdout,
            "stderr": result.stderr,
        }
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": f"timeout after {timeout}s", "args": args}
    except Exception as e:
        return {"ok": False, "error": str(e), "args": args}


def rpc(method: str, params: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Call `tasks rpc <method> <json>` and return the parsed result."""
    res = run_tasks(["rpc", method, json.dumps(params or {})], timeout=20)
    if not res.get("ok"):
        raise RuntimeError(res.get("stderr") or res.get("error") or "tasks rpc failed")
    out = (res.get("stdout") or "").strip()
    if not out:
        raise RuntimeError("tasks rpc returned no output")
    payload = json.loads(out)
    return payload.get("result", payload)


def result_payload(data: Any, hint: Optional[str] = None) -> CallToolResult:
    payload = {"agent": _ACTIVE_AGENT_NAME, "data": data}
    if hint:
        payload["hint"] = hint
    return CallToolResult(
        content=[
            {
                "type": "text",
                "text": json.dumps(payload, indent=2, ensure_ascii=False, default=str),
            }
        ]
    )


# ─────────────────────────────────────────────────────────────
# MCP Server
# ─────────────────────────────────────────────────────────────

app = Server("hubsys-tasks")


async def list_tools(ctx, params) -> ListToolsResult:
    return ListToolsResult(
        tools=[
            Tool(
                name="tasks_context",
                description=(
                    "Snapshot of the current task state for an agent session. Returns: "
                    "tasks IN_PROGRESS (yours if assigned), tasks BLOCKED, today's stats, "
                    "and a hint. CALL THIS AT THE START OF EVERY SESSION to load context."
                ),
                input_schema={"type": "object", "properties": {}, "additionalProperties": False},
            ),
            Tool(
                name="tasks_list",
                description="List tasks with optional filters (project, status, priority, q for free-text search).",
                input_schema={
                    "type": "object",
                    "properties": {
                        "project": {"type": "string"},
                        "status": {"type": "string", "description": "TODO, IN_PROGRESS, BLOCKED, REVIEW, DONE"},
                        "priority": {"type": "string", "description": "P1/P2/P3/P4 or CRITICAL/HIGH/MEDIUM/LOW"},
                        "q": {"type": "string", "description": "Free-text search in title/description"},
                    },
                    "additionalProperties": False,
                },
            ),
            Tool(
                name="tasks_show",
                description="Show task details: title, description, status, priority, tags, branch, assignees, notes history.",
                input_schema={
                    "type": "object",
                    "properties": {"id": {"type": "string"}},
                    "required": ["id"],
                    "additionalProperties": False,
                },
            ),
            Tool(
                name="tasks_add",
                description="Create a new task. Returns the assigned ID (e.g. TAS-13).",
                input_schema={
                    "type": "object",
                    "properties": {
                        "title": {"type": "string"},
                        "project": {"type": "string", "description": "Project slug (e.g. tasks, hubsys, infra)"},
                        "priority": {"type": "string"},
                        "description": {"type": "string"},
                        "tags": {"type": "string", "description": "Comma-separated: 'oauth,api'"},
                        "branch": {"type": "string"},
                    },
                    "required": ["title"],
                    "additionalProperties": False,
                },
            ),
            Tool(
                name="tasks_note",
                description="Add a note to a task. Notes are append-only and timestamped.",
                input_schema={
                    "type": "object",
                    "properties": {
                        "id": {"type": "string"},
                        "note": {"type": "string"},
                    },
                    "required": ["id", "note"],
                    "additionalProperties": False,
                },
            ),
            Tool(
                name="tasks_start",
                description="Mark a task as IN_PROGRESS.",
                input_schema={
                    "type": "object",
                    "properties": {"id": {"type": "string"}},
                    "required": ["id"],
                    "additionalProperties": False,
                },
            ),
            Tool(
                name="tasks_done",
                description="Mark a task as DONE. Optional resolution note.",
                input_schema={
                    "type": "object",
                    "properties": {
                        "id": {"type": "string"},
                        "note": {"type": "string"},
                    },
                    "required": ["id"],
                    "additionalProperties": False,
                },
            ),
            Tool(
                name="tasks_block",
                description="Mark a task as BLOCKED with a reason.",
                input_schema={
                    "type": "object",
                    "properties": {
                        "id": {"type": "string"},
                        "reason": {"type": "string"},
                    },
                    "required": ["id", "reason"],
                    "additionalProperties": False,
                },
            ),
            Tool(
                name="tasks_assign",
                description="Assign a member to a task (auto-creates member if missing).",
                input_schema={
                    "type": "object",
                    "properties": {
                        "id": {"type": "string"},
                        "member": {"type": "string"},
                    },
                    "required": ["id", "member"],
                    "additionalProperties": False,
                },
            ),
            Tool(
                name="tasks_search",
                description="Full-text search across task titles, descriptions, and notes.",
                input_schema={
                    "type": "object",
                    "properties": {"q": {"type": "string"}},
                    "required": ["q"],
                    "additionalProperties": False,
                },
            ),
            Tool(
                name="tasks_stats",
                description="Ecosystem stats: total tasks, done, by project, by status.",
                input_schema={"type": "object", "properties": {}, "additionalProperties": False},
            ),
            Tool(
                name="tasks_projects",
                description="List all projects with task counts and progress.",
                input_schema={"type": "object", "properties": {}, "additionalProperties": False},
            ),
        ]
    )


async def call_tool(ctx, params) -> CallToolResult:
    global _ACTIVE_AGENT_NAME
    _ACTIVE_AGENT_NAME = resolve_agent_name(ctx)
    name = params.name
    arguments = params.arguments or {}
    try:
        if name == "tasks_context":
            return _tasks_context()
        if name == "tasks_list":
            return _tasks_list(arguments)
        if name == "tasks_show":
            return _tasks_show(arguments)
        if name == "tasks_add":
            return _tasks_add(arguments)
        if name == "tasks_note":
            return _tasks_note(arguments)
        if name == "tasks_start":
            return _tasks_start(arguments)
        if name == "tasks_done":
            return _tasks_done(arguments)
        if name == "tasks_block":
            return _tasks_block(arguments)
        if name == "tasks_assign":
            return _tasks_assign(arguments)
        if name == "tasks_search":
            return _tasks_search(arguments)
        if name == "tasks_stats":
            return _tasks_stats()
        if name == "tasks_projects":
            return _tasks_projects()
        return result_payload({"error": f"unknown tool: {name}"})
    except Exception as e:
        return result_payload(
            {"error": str(e), "tool": name, "args": arguments, "traceback": True}
        )


# ─────────────────────────────────────────────────────────────
# Tool implementations
# ─────────────────────────────────────────────────────────────


def _tasks_context() -> List[TextContent]:
    data = rpc("tasks.context")
    in_progress = data.get("in_progress", [])
    blocked = data.get("blocked", [])
    today_done = data.get("today_done", [])
    stats = data.get("stats", {})
    total = stats.get("total") or 0
    done = stats.get("done") or 0
    pct = round((done / total) * 100, 1) if total else 0

    hint = None
    if in_progress:
        hint = f"Masz {len(in_progress)} zadań w toku. Zacznij od tasks_show na pierwszym z nich."
    elif blocked:
        hint = f"Masz {len(blocked)} zablokowanych zadań. Rozważ odblokowanie lub zmianę scope."
    elif stats.get("todo", 0) > 0:
        hint = "Brak zadań w toku. Sprawdź tasks_list, weź coś TODO do roboty: tasks_start <ID>."

    return result_payload(
        {
            "agent": _ACTIVE_AGENT_NAME,
            "in_progress": in_progress[:10],
            "blocked": blocked[:10],
            "today_done": today_done[:10],
            "stats": {**stats, "pct_done": pct},
        },
        hint=hint,
    )


def _tasks_list(arguments: Dict[str, Any]) -> List[TextContent]:
    params = {k: arguments[k] for k in ("project", "status", "priority", "q") if arguments.get(k)}
    data = rpc("tasks.query", params)
    rows = data.get("tasks", [])
    return result_payload({"count": data.get("count", len(rows)), "tasks": rows})


def _tasks_show(arguments: Dict[str, Any]) -> List[TextContent]:
    tid = arguments.get("id")
    if not tid:
        return result_payload({"error": "id required"})
    return result_payload(rpc("tasks.get", {"id": tid}))


def _tasks_add(arguments: Dict[str, Any]) -> List[TextContent]:
    title = arguments.get("title")
    if not title:
        return result_payload({"error": "title required"})
    args = ["add", title]
    if arguments.get("project"):
        args.append(f"--project={arguments['project']}")
    if arguments.get("priority"):
        args.append(f"--priority={arguments['priority']}")
    if arguments.get("description"):
        args.append(f"--desc={arguments['description']}")
    if arguments.get("tags"):
        args.append(f"--tag={arguments['tags']}")
    if arguments.get("branch"):
        args.append(f"--branch={arguments['branch']}")
    res = run_tasks(args, timeout=20)
    new_id = None
    for line in res.get("stdout", "").splitlines():
        if "✓ Utworzono zadanie" in line or "Utworzono zadanie" in line:
            for tok in line.split():
                if "-" in tok and any(c.isdigit() for c in tok):
                    new_id = tok.strip("[]•,:")
                    break
    return result_payload(
        {
            "ok": res.get("ok"),
            "new_id": new_id,
            "stdout": res.get("stdout", "").strip(),
            "stderr": res.get("stderr", "").strip(),
        },
        hint=(
            f"Zapisz new_id={new_id}. Użyj tasks_note żeby dokumentować postęp i tasks_done gdy skończysz."
            if new_id
            else None
        ),
    )


def _tasks_note(arguments: Dict[str, Any]) -> List[TextContent]:
    tid, note = arguments.get("id"), arguments.get("note")
    if not tid or not note:
        return result_payload({"error": "id and note required"})
    res = run_tasks(["note", tid, note])
    return result_payload({"id": tid, "ok": res.get("ok"), "stdout": res.get("stdout", "")})


def _tasks_start(arguments: Dict[str, Any]) -> List[TextContent]:
    tid = arguments.get("id")
    if not tid:
        return result_payload({"error": "id required"})
    res = run_tasks(["start", tid])
    return result_payload({"id": tid, "ok": res.get("ok"), "stdout": res.get("stdout", "")})


def _tasks_done(arguments: Dict[str, Any]) -> List[TextContent]:
    tid = arguments.get("id")
    if not tid:
        return result_payload({"error": "id required"})
    args = ["done", tid]
    if arguments.get("note"):
        args.append(arguments["note"])
    res = run_tasks(args)
    return result_payload({"id": tid, "ok": res.get("ok"), "stdout": res.get("stdout", "")})


def _tasks_block(arguments: Dict[str, Any]) -> List[TextContent]:
    tid, reason = arguments.get("id"), arguments.get("reason")
    if not tid or not reason:
        return result_payload({"error": "id and reason required"})
    res = run_tasks(["block", tid, reason])
    return result_payload({"id": tid, "ok": res.get("ok"), "stdout": res.get("stdout", "")})


def _tasks_assign(arguments: Dict[str, Any]) -> List[TextContent]:
    tid, member = arguments.get("id"), arguments.get("member")
    if not tid or not member:
        return result_payload({"error": "id and member required"})
    res = run_tasks(["assign", tid, member])
    return result_payload(
        {"id": tid, "member": member, "ok": res.get("ok"), "stdout": res.get("stdout", "")}
    )


def _tasks_search(arguments: Dict[str, Any]) -> List[TextContent]:
    q = arguments.get("q")
    if not q:
        return result_payload({"error": "q required"})
    return result_payload(rpc("tasks.search", {"q": q}))


def _tasks_stats() -> List[TextContent]:
    data = rpc("tasks.stats")
    return result_payload(
        {
            "total": data.get("total", 0),
            "by_project": data.get("by_project", []),
            "by_status": data.get("by_status", data.get("stats", [])),
        }
    )


def _tasks_projects() -> List[TextContent]:
    data = rpc("tasks.projects")
    return result_payload(
        {"count": data.get("count", 0), "projects": data.get("projects", [])}
    )


# ─────────────────────────────────────────────────────────────
# Bootstrap
# ─────────────────────────────────────────────────────────────


async def main():
    if not Path(TASKS_BIN).exists():
        print(f"FATAL: tasks CLI not found at {TASKS_BIN}", file=sys.stderr)
        sys.exit(1)
    # Register handlers (MCP v2 API: add_request_handler)
    from mcp_types import CallToolRequestParams, PaginatedRequestParams
    app.add_request_handler("tools/list", PaginatedRequestParams, list_tools)
    app.add_request_handler("tools/call", CallToolRequestParams, call_tool)
    async with stdio_server() as (read_stream, write_stream):
        await app.run(read_stream, write_stream, app.create_initialization_options())


if __name__ == "__main__":
    asyncio.run(main())
