#!/usr/bin/env python3
"""Fill Pages HTML + config from env (CONTRACT, INDEXER, INDEXER_WS, PUBLIC_PATH).

Modes:
  setup     — write static dist/ from index.setup.template.html (no Trunk)
  directory — write crates/profile-frontend/index.html for Trunk
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
from pathlib import Path

BOOT = {
    "brand": "Profile",
    "heading": "Setup",
    "connect": {"idle": "Connect wallet", "done": "Connected"},
    "deploy": {"idle": "Deploy directory", "done": "Deployed"},
    "address": "Directory contract address",
    "copy": {"idle": "Copy", "done": "Copied"},
}


def config() -> dict:
    return {
        "network": "preview",
        "contract": os.environ.get("CONTRACT", "").strip(),
        "indexer": os.environ["INDEXER"],
        "indexer_ws": os.environ["INDEXER_WS"],
    }


def write_public_meta(pub: Path, cfg: dict) -> None:
    pub.mkdir(parents=True, exist_ok=True)
    (pub / "config.json").write_text(json.dumps(cfg, indent=2) + "\n")
    (pub / ".nojekyll").write_text("")


def fill(template: str, cfg: dict, public: str, *, setup: bool) -> str:
    text = template
    text = text.replace("__CONFIG__", json.dumps(cfg, separators=(",", ":")))
    text = text.replace("__BASE_JSON__", json.dumps(public))
    text = text.replace("__BASE__", public)
    if setup:
        text = text.replace("__BOOT_LABELS__", json.dumps(BOOT, separators=(",", ":")))
    return text


def _replace_tree(src: Path, dest: Path) -> None:
    if dest.exists():
        shutil.rmtree(dest, ignore_errors=True)
    if dest.exists():
        raise SystemExit(f"could not clear {dest} (is a server using dist/?)")
    shutil.copytree(src, dest)


def write_setup_dist(root: Path, cfg: dict, public: str) -> None:
    pub = root / "crates/profile-frontend/public"
    write_public_meta(pub, cfg)
    text = fill(
        (root / "crates/profile-frontend/index.setup.template.html").read_text(),
        cfg,
        public,
        setup=True,
    )
    staging = root / ".dist-setup-staging"
    if staging.exists():
        shutil.rmtree(staging, ignore_errors=True)
    staging.mkdir()
    shutil.copytree(pub / "js", staging / "js")
    if (pub / "zk").is_dir():
        shutil.copytree(pub / "zk", staging / "zk")
    shutil.copy2(pub / "style.css", staging / "style.css")
    shutil.copy2(pub / "config.json", staging / "config.json")
    shutil.copy2(pub / ".nojekyll", staging / ".nojekyll")
    (staging / "index.html").write_text(text)
    (staging / "404.html").write_text(text)

    dist = root / "dist"
    if dist.exists():
        shutil.rmtree(dist, ignore_errors=True)
    if dist.exists():
        _replace_tree(staging / "js", dist / "js")
        if (staging / "zk").is_dir():
            _replace_tree(staging / "zk", dist / "zk")
        for name in ("style.css", "config.json", ".nojekyll", "index.html", "404.html"):
            shutil.copy2(staging / name, dist / name)
        shutil.rmtree(staging, ignore_errors=True)
        return
    staging.rename(dist)


def write_directory_index(root: Path, cfg: dict, public: str) -> None:
    """Generate Trunk entry HTML (gitignored). Source: index.directory.template.html."""
    pub = root / "crates/profile-frontend/public"
    write_public_meta(pub, cfg)
    text = fill(
        (root / "crates/profile-frontend/index.directory.template.html").read_text(),
        cfg,
        public,
        setup=False,
    )
    (root / "crates/profile-frontend/index.html").write_text(text)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("setup", "directory"))
    parser.add_argument("--root", default=".")
    args = parser.parse_args()
    root = Path(args.root).resolve()
    cfg = config()
    public = os.environ["PUBLIC_PATH"]
    if args.mode == "setup":
        write_setup_dist(root, cfg, public)
    else:
        write_directory_index(root, cfg, public)


if __name__ == "__main__":
    main()
