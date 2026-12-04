from __future__ import annotations

import json
import urllib.error
import urllib.request
from urllib.parse import urlencode
from typing import Any, Dict, Optional


DEFAULT_BASE_URL = "https://arcdraw.vercel.app/api/v1/developer/v1"


class ArcDrawError(Exception):
    def __init__(self, message: str, status: int = 0, code: str = "ARCDRAW_ERROR", details: Any = None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.details = details


class ArcDraw:
    def __init__(self, api_key: str, base_url: str = DEFAULT_BASE_URL, timeout: float = 30.0):
        if not api_key or not isinstance(api_key, str):
            raise ValueError("ArcDraw requires an API key")
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    def request(self, path: str, method: str = "GET", body: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        payload = json.dumps(body).encode("utf-8") if body is not None else None
        request = urllib.request.Request(
            self.base_url + path,
            data=payload,
            method=method,
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Accept": "application/json",
                **({"Content-Type": "application/json"} if payload is not None else {}),
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                data = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            try:
                data = json.loads(error.read().decode("utf-8"))
            except Exception:
                data = {}
            detail = data.get("error", {}) if isinstance(data, dict) else {}
            raise ArcDrawError(detail.get("message", f"ArcDraw request failed ({error.code})"), error.code, detail.get("code", "ARCDRAW_REQUEST_FAILED"), detail.get("details")) from error
        except (urllib.error.URLError, TimeoutError) as error:
            raise ArcDrawError(f"Could not reach ArcDraw: {error}", code="ARCDRAW_NETWORK_ERROR") from error
        return data.get("data", data)

    def me(self) -> Dict[str, Any]:
        return self.request("/me")

    def list_teams(self) -> list[Dict[str, Any]]:
        return self.request("/teams").get("teams", [])

    def create_team(self, name: str, description: str = "", color: str = "#64748b") -> Dict[str, Any]:
        return self.request("/teams", method="POST", body={"name": name, "description": description, "color": color}).get("team", {})

    def update_team(self, team_id: str, **patch: Any) -> Dict[str, Any]:
        return self.request(f"/teams/{team_id}", method="PATCH", body=patch).get("team", {})

    def add_team_member(self, team_id: str, email: str, role: str = "member") -> Dict[str, Any]:
        return self.request(f"/teams/{team_id}/members", method="POST", body={"email": email, "role": role}).get("team", {})

    def remove_team_member(self, team_id: str, user_id: str) -> bool:
        return bool(self.request(f"/teams/{team_id}/members/{user_id}", method="DELETE").get("removed"))

    def list_projects(self) -> list[Dict[str, Any]]:
        return self.request("/projects").get("projects", [])

    def list_boards(self) -> list[Dict[str, Any]]:
        return self.request("/boards").get("boards", [])

    def list_project_boards(self, project_id: str) -> list[Dict[str, Any]]:
        return self.request(f"/projects/{project_id}/boards").get("boards", [])

    def link_project_board(self, project_id: str, board_id: str) -> Dict[str, Any]:
        return self.request(f"/projects/{project_id}/boards", method="POST", body={"boardId": board_id}).get("board", {})

    def unlink_project_board(self, project_id: str, board_id: str) -> bool:
        return bool(self.request(f"/projects/{project_id}/boards/{board_id}", method="DELETE").get("unlinked"))

    def list_tasks(self, project_id: Optional[str] = None, status: Optional[str] = None) -> list[Dict[str, Any]]:
        query = {}
        if project_id:
            query["projectId"] = project_id
        if status:
            query["status"] = status
        suffix = "?" + urlencode(query) if query else ""
        return self.request(f"/tasks{suffix}").get("tasks", [])

    def create_project(self, name: str, **options: Any) -> Dict[str, Any]:
        return self.request("/projects", method="POST", body={"name": name, **options}).get("project", {})

    def update_project(self, project_id: str, **patch: Any) -> Dict[str, Any]:
        return self.request(f"/projects/{project_id}", method="PATCH", body=patch).get("project", {})

    def archive_project(self, project_id: str) -> bool:
        return bool(self.request(f"/projects/{project_id}", method="DELETE").get("archived"))

    def list_documents(self, project_id: str) -> list[Dict[str, Any]]:
        return self.request(f"/projects/{project_id}/documents").get("documents", [])

    def create_document(self, project_id: str, title: str, content: str = "") -> Dict[str, Any]:
        return self.request(f"/projects/{project_id}/documents", method="POST", body={"title": title, "content": content}).get("document", {})

    def update_document(self, document_id: str, **patch: Any) -> Dict[str, Any]:
        return self.request(f"/documents/{document_id}", method="PATCH", body=patch).get("document", {})

    def archive_document(self, document_id: str) -> bool:
        return bool(self.request(f"/documents/{document_id}", method="DELETE").get("archived"))

    def list_milestones(self, project_id: str) -> list[Dict[str, Any]]:
        return self.request(f"/projects/{project_id}/milestones").get("milestones", [])

    def create_milestone(self, project_id: str, title: str, **options: Any) -> Dict[str, Any]:
        return self.request(f"/projects/{project_id}/milestones", method="POST", body={"title": title, **options}).get("milestone", {})

    def update_milestone(self, project_id: str, milestone_id: str, **patch: Any) -> Dict[str, Any]:
        return self.request(f"/projects/{project_id}/milestones/{milestone_id}", method="PATCH", body=patch).get("milestone", {})

    def create_task(self, project_id: str, title: str, **options: Any) -> Dict[str, Any]:
        return self.request(f"/projects/{project_id}/tasks", method="POST", body={"title": title, **options}).get("task", {})

    def update_task(self, task_id: str, **patch: Any) -> Dict[str, Any]:
        return self.request(f"/tasks/{task_id}", method="PATCH", body=patch).get("task", {})

    def archive_task(self, task_id: str) -> bool:
        return bool(self.request(f"/tasks/{task_id}", method="DELETE").get("archived"))

    def list_channels(self) -> list[Dict[str, Any]]:
        return self.request("/channels").get("channels", [])

    def create_channel(self, name: str, description: str = "", channel_type: str = "public", member_ids: Optional[list[str]] = None) -> Dict[str, Any]:
        return self.request("/channels", method="POST", body={"name": name, "description": description, "type": channel_type, "memberIds": member_ids or []}).get("channel", {})

    def create_direct_message(self, member_id: str) -> Dict[str, Any]:
        return self.request("/channels/direct", method="POST", body={"memberId": member_id}).get("channel", {})

    def list_channel_messages(self, channel_id: str) -> list[Dict[str, Any]]:
        return self.request(f"/channels/{channel_id}/messages").get("messages", [])

    def send_channel_message(self, channel_id: str, body: str, parent_id: Optional[str] = None) -> Dict[str, Any]:
        payload = {"body": body}
        if parent_id:
            payload["parentId"] = parent_id
        return self.request(f"/channels/{channel_id}/messages", method="POST", body=payload).get("message", {})

    def list_activity(self, project_id: Optional[str] = None) -> list[Dict[str, Any]]:
        suffix = "?" + urlencode({"projectId": project_id}) if project_id else ""
        return self.request(f"/activity{suffix}").get("activity", [])

    def list_resources(self, project_id: Optional[str] = None) -> list[Dict[str, Any]]:
        suffix = "?" + urlencode({"projectId": project_id}) if project_id else ""
        return self.request(f"/resources{suffix}").get("resources", [])

    def import_figma_selection(self, selection: Dict[str, Any]) -> Dict[str, Any]:
        return self.request("/figma/import", method="POST", body=selection).get("resource", {})

    def link_github_repository(self, url: str, project_id: Optional[str] = None, title: Optional[str] = None) -> Dict[str, Any]:
        return self.request("/resources/github", method="POST", body={"url": url, "projectId": project_id, "title": title}).get("resource", {})

