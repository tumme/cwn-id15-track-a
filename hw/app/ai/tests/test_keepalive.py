"""Regression tests for NGINX and Uvicorn upstream keep-alive alignment."""

import os
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

import modal_pipeline  # noqa: E402


class KeepaliveConfigTest(unittest.TestCase):
    def test_every_nginx_variant_ages_upstream_connections_before_uvicorn(self) -> None:
        with tempfile.TemporaryDirectory(prefix="sitegate-keepalive-") as temporary:
            root = Path(temporary)
            output = root / "results" / "serving"
            temp_conf = root / "active-nginx.conf"
            output.mkdir(parents=True)
            with patch.dict(os.environ, {"AI_API_KEY": "test-only-key"}):
                for mode, workers in (
                    ("c1", [8101]),
                    ("c2", [8101]),
                    ("c3", [8101, 8102, 8201, 8202]),
                ):
                    modal_pipeline._render_nginx(mode, workers, output=output, temp_conf=temp_conf)

            configs = [
                output / "nginx_c1.conf",
                output / "nginx_c2.conf",
                output / "nginx.conf",
                AI_ROOT / "serve" / "nginx.conf.template",
            ]
            self.assertTrue(all(path.is_file() for path in configs))
            nginx_timeouts: list[int] = []
            for config in configs:
                content = config.read_text(encoding="utf-8")
                upstream = re.search(r"upstream gpu_models\s*\{(?P<body>.*?)\n\s*}", content, re.S)
                self.assertIsNotNone(upstream, str(config))
                timeout = re.search(r"\bkeepalive_timeout\s+(\d+)s\s*;", upstream.group("body"))
                self.assertIsNotNone(timeout, str(config))
                nginx_timeouts.append(int(timeout.group(1)))

            command_timeout = self._worker_command_timeout()
            self.assertEqual(command_timeout, modal_pipeline.UVICORN_KEEPALIVE_TIMEOUT_SECONDS)
            cluster_script = (AI_ROOT / "serve" / "start_cluster.sh").read_text(encoding="utf-8")
            shell_timeout = re.search(r"--timeout-keep-alive\s+(\d+)", cluster_script)
            self.assertIsNotNone(shell_timeout)
            self.assertEqual(int(shell_timeout.group(1)), command_timeout)
            self.assertTrue(all(timeout < command_timeout for timeout in nginx_timeouts), nginx_timeouts)

    def _worker_command_timeout(self) -> int:
        class FakeProcess:
            pass

        with tempfile.TemporaryDirectory(prefix="sitegate-worker-command-") as temporary:
            output = Path(temporary)
            with patch.object(modal_pipeline, "AI_ROOT", Path(temporary)), patch.dict(
                os.environ, {"AI_API_KEY": "test-only-key"}, clear=False
            ), patch("modal_pipeline.subprocess.Popen", return_value=FakeProcess()) as popen:
                services = modal_pipeline.GpuServices(output, output / "best.pt")
                services.start_worker(0, 8101, 1)

                command = popen.call_args.args[0]
                self.assertIn("--timeout-keep-alive", command)
                result = int(command[command.index("--timeout-keep-alive") + 1])
                popen.call_args.kwargs["stdout"].close()
                return result


if __name__ == "__main__":
    unittest.main()
