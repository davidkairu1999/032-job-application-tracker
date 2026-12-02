"""Verify the installed wheel over real HTTP, including a persisted restart."""

import json
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
import venv
from pathlib import Path


def main():
    root = Path(__file__).resolve().parents[1]
    qa = root / ".qa"
    qa.mkdir(exist_ok=True)
    wheels = list((root / "backend" / "dist").glob("*.whl"))
    assert len(wheels) == 1, "Expected one wheel"
    with tempfile.TemporaryDirectory(prefix="wheel-", dir=qa) as folder:
        temporary = Path(folder)
        environment = temporary / "environment"
        venv.EnvBuilder(with_pip=True).create(environment)
        python = environment / "bin" / "python"
        subprocess.run(
            [
                str(python),
                "-m",
                "pip",
                "--disable-pip-version-check",
                "install",
                "--constraint",
                str(root / "backend/requirements-dev.txt"),
                str(wheels[0]),
            ],
            check=True,
            cwd=temporary,
        )
        subprocess.run(
            [
                str(python),
                "-I",
                "-c",
                "import tracker,pathlib,sys; "
                "p=pathlib.Path(tracker.__file__).resolve(); "
                "assert 'site-packages' in p.parts; "
                "assert p.is_relative_to(pathlib.Path(sys.prefix)); "
                "print('PASS: installed import outside source tree')",
            ],
            check=True,
            cwd=temporary,
        )
        subprocess.run([str(python), "-m", "pip", "check"], check=True, cwd=temporary)
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        base = f"http://127.0.0.1:{port}"

        def request(path, payload=None, method=None):
            headers = {"Origin": base, "X-Requested-With": "Project100"}
            if payload is not None:
                headers["Content-Type"] = "application/json"
            req = urllib.request.Request(
                base + path,
                data=json.dumps(payload).encode() if payload else None,
                headers=headers,
                method=method,
            )
            with urllib.request.urlopen(req, timeout=5) as response:
                return None if response.status == 204 else json.load(response)

        def start():
            process = subprocess.Popen(
                [
                    str(python),
                    "-I",
                    "-m",
                    "tracker",
                    "--db",
                    str(temporary / "probe.sqlite"),
                    "--port",
                    str(port),
                ],
                cwd=temporary,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            for _ in range(100):
                if process.poll() is not None:
                    raise RuntimeError("Installed server failed to start")
                try:
                    request("/api/health")
                    return process
                except (urllib.error.URLError, TimeoutError):
                    time.sleep(0.05)
            process.terminate()
            process.wait(timeout=10)
            raise RuntimeError("Installed server not ready")

        process = start()
        try:
            company = request("/api/companies", {"name": "Installed Fictional Studio"})
            payload = {
                "company_id": company["id"],
                "position": "Installed package engineer",
                "source_url": "https://studio.example/jobs/test",
                "application_date": "2026-12-01",
                "follow_up_date": "2026-12-04",
                "notes": "Synthetic packaging verification",
                "status": "saved",
            }
            application = request("/api/applications", payload)
            path = "/api/applications/" + application["id"]
            applied = request(path + "/status", {"status": "applied"}, method="PATCH")
            assert applied["status"] == "applied"
            assert (
                request(path + "/status", {"status": "applied"}, method="PATCH")
                == applied
            )
            assert len(request(path + "/history")) == 2
        finally:
            process.terminate()
            process.wait(timeout=10)
        process = start()
        try:
            assert request(path) == applied
            history = request(path + "/history")
            assert [row["to_status"] for row in history] == ["saved", "applied"]
            summary = request("/api/summary?as_of=2026-12-02&days=14")
            assert summary["status_counts"]["applied"] == 1
            assert summary["upcoming"][0]["id"] == application["id"]
            updated = request(
                path,
                {**payload, "notes": "Edited synthetic notes", "status": "interview"},
                method="PUT",
            )
            assert updated["notes"] == "Edited synthetic notes"
            assert [row["to_status"] for row in request(path + "/history")] == [
                "saved",
                "applied",
                "interview",
            ]
            request(path, method="DELETE")
            assert request("/api/applications") == []
            assert request("/api/summary")["total_applications"] == 0
        finally:
            process.terminate()
            process.wait(timeout=10)
    print(
        "PASS: installed wheel, real HTTP CRUD, atomic history and restart persistence"
    )


if __name__ == "__main__":
    main()
