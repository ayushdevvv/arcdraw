import json
import unittest
from unittest.mock import patch

from arcdraw import ArcDraw, ArcDrawError


class FakeResponse:
    def __init__(self, payload, status=200):
        self.payload = payload
        self.status = status

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self):
        return json.dumps(self.payload).encode("utf-8")


class ArcDrawClientTests(unittest.TestCase):
    def test_me_returns_data_envelope_and_bearer_header(self):
        client = ArcDraw("arc_live_test_key_12345678901234567890")
        with patch("urllib.request.urlopen", return_value=FakeResponse({"data": {"workspaceId": "w1"}})) as open_url:
            result = client.me()
        self.assertEqual(result["workspaceId"], "w1")
        request = open_url.call_args.args[0]
        self.assertEqual(request.get_header("Authorization"), "Bearer arc_live_test_key_12345678901234567890")

    def test_task_filters_are_url_encoded(self):
        client = ArcDraw("arc_live_test_key_12345678901234567890")
        with patch("urllib.request.urlopen", return_value=FakeResponse({"data": {"tasks": []}})) as open_url:
            client.list_tasks(status="in progress")
        self.assertIn("status=in+progress", open_url.call_args.args[0].full_url)

    def test_channel_and_team_operations_use_expected_routes(self):
        client = ArcDraw("arc_live_test_key_12345678901234567890")
        with patch("urllib.request.urlopen", side_effect=[
            FakeResponse({"data": {"channel": {"id": "c1"}}}),
            FakeResponse({"data": {"channel": {"id": "dm1"}}}),
            FakeResponse({"data": {"message": {"id": "m1"}}}),
            FakeResponse({"data": {"team": {"id": "t1"}}}),
        ]) as open_url:
            channel = client.create_channel("announcements")
            direct = client.create_direct_message("user-1")
            message = client.send_channel_message("channel-1", "Hello")
            team = client.update_team("team-1", description="Updated")
        self.assertEqual(channel["id"], "c1")
        self.assertEqual(direct["id"], "dm1")
        self.assertEqual(message["id"], "m1")
        self.assertEqual(team["id"], "t1")
        urls = [call.args[0].full_url for call in open_url.call_args_list]
        self.assertTrue(urls[0].endswith("/channels"))
        self.assertTrue(urls[1].endswith("/channels/direct"))
        self.assertTrue(urls[2].endswith("/channels/channel-1/messages"))
        self.assertTrue(urls[3].endswith("/teams/team-1"))

    def test_missing_api_key_is_rejected(self):
        with self.assertRaises(ValueError):
            ArcDraw("")



    def test_project_board_link_operations(self):
        calls = []
        client = ArcDraw("arc_live_test")
        def fake_request(path, method="GET", body=None):
            calls.append((path, method, body))
            if method == "POST": return {"board": {"id": "board-1"}}
            if method == "DELETE": return {"unlinked": True}
            return {"boards": [{"id": "board-1"}]}
        client.request = fake_request
        self.assertEqual(client.list_boards()[0]["id"], "board-1")
        self.assertEqual(client.list_project_boards("project-1")[0]["id"], "board-1")
        self.assertEqual(client.link_project_board("project-1", "board-1")["id"], "board-1")
        self.assertTrue(client.unlink_project_board("project-1", "board-1"))
        self.assertEqual(calls[2], ("/projects/project-1/boards", "POST", {"boardId": "board-1"}))


if __name__ == "__main__":
    unittest.main()
