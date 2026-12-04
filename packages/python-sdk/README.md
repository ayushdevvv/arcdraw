# ArcDraw Workspace Python SDK

Official Python SDK for the ArcDraw Developer API. Uses only the Python standard library.

## Install

```bash
pip install arcdraw-workspace-sdk
```

## Usage

```python
import os
from arcdraw import ArcDraw

arc = ArcDraw(api_key=os.environ["ARCDRAW_API_KEY"])
account = arc.me()
projects = arc.list_projects()

project = arc.create_project(
    "Product launch",
    description="Plan and ship the next release",
    status="active",
    priority="high",
)
document = arc.create_document(project["id"], "Product brief", "# Goal\nShip the next experience.")
task = arc.create_task(project["id"], "Prepare release notes")
arc.update_task(task["id"], status="in_progress")
```

## Channels and activity

```python
documents = arc.list_documents(project["id"])

for channel in arc.list_channels():
    print(channel["name"])

activity = arc.list_activity(project["id"])
```

## Figma resource import

```python
arc.import_figma_selection({
    "fileKey": "FIGMA_FILE_KEY",
    "fileName": "Product exploration",
    "url": "https://www.figma.com/design/FILE_KEY/...",
    "selectedNodes": [{"id": "12:34", "name": "Hero", "type": "FRAME"}],
})
```

Create a scoped API key from ArcDraw → Projects → Developer tools (`</>`). Store it in environment variables or a secret manager. Never commit it or embed it in browser apps. See the API scope table in the JavaScript SDK README.


## Teams and repository resources

```python
teams = arc.list_teams()
team = arc.create_team("Platform", description="Platform engineering")
repository = arc.link_github_repository(
    "https://github.com/acme/product",
    project_id="PROJECT_ID",
)
```

GitHub linking currently stores public repository context. Private repository access, pull request sync, and commit webhooks require a later OAuth integration.


## Security

Use this SDK from trusted server-side Python services. Store API keys in environment variables or a secret manager. Do not publish workspace API keys in browser JavaScript, desktop/mobile binaries or public notebooks.

The distribution name is `arcdraw-workspace-sdk`; the Python import name is `arcdraw`. The distribution name must be checked and reserved on PyPI before publication.
