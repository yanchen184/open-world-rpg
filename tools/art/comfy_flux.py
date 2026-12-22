"""Generates one image with Flux dev on a local ComfyUI (http://127.0.0.1:8188) and copies it to <out.png>.

Usage: python tools/art/comfy_flux.py <prompt.txt> <out.png> [seed] [width] [height]
  The prompt file is appended to tools/art/prompts/style.txt.
  Waits until the ComfyUI queue is empty before queueing, so jobs from other clients are never stacked.

Requires a ComfyUI that lists flux1-dev-fp8.safetensors (UNETLoader), clip_l.safetensors and
t5xxl_fp8_e4m3fn.safetensors (DualCLIPLoader) and ae.safetensors (VAELoader).
"""
import json
import pathlib
import shutil
import sys
import time
import urllib.request

HOST = "http://127.0.0.1:8188"
OUTPUT_DIR = pathlib.Path(r"C:\Users\user\Documents\ComfyUI\output")
STYLE = pathlib.Path(__file__).parent / "prompts" / "style.txt"
STEPS = 24
GUIDANCE = 3.5
POLL_S = 2
TIMEOUT_S = 900


def get(path: str) -> dict:
    with urllib.request.urlopen(HOST + path, timeout=30) as r:
        return json.load(r)


def post(path: str, body: dict) -> dict:
    req = urllib.request.Request(HOST + path, json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def workflow(text: str, seed: int, width: int, height: int, prefix: str) -> dict:
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": "flux1-dev-fp8.safetensors", "weight_dtype": "fp8_e4m3fn"}},
        "2": {"class_type": "DualCLIPLoader", "inputs": {"clip_name1": "clip_l.safetensors", "clip_name2": "t5xxl_fp8_e4m3fn.safetensors", "type": "flux"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": "ae.safetensors"}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": text, "clip": ["2", 0]}},
        "5": {"class_type": "FluxGuidance", "inputs": {"guidance": GUIDANCE, "conditioning": ["4", 0]}},
        "6": {"class_type": "CLIPTextEncode", "inputs": {"text": "", "clip": ["2", 0]}},
        "7": {"class_type": "EmptySD3LatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
        "8": {"class_type": "KSampler", "inputs": {
            "model": ["1", 0], "positive": ["5", 0], "negative": ["6", 0], "latent_image": ["7", 0],
            "seed": seed, "steps": STEPS, "cfg": 1.0, "sampler_name": "euler", "scheduler": "simple", "denoise": 1.0}},
        "9": {"class_type": "VAEDecode", "inputs": {"samples": ["8", 0], "vae": ["3", 0]}},
        "10": {"class_type": "SaveImage", "inputs": {"images": ["9", 0], "filename_prefix": prefix}},
    }


def wait_idle() -> None:
    while True:
        q = get("/queue")
        if not q["queue_running"] and not q["queue_pending"]:
            return
        time.sleep(POLL_S)


def main() -> None:
    prompt_file, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    width = int(sys.argv[4]) if len(sys.argv) > 4 else 1024
    height = int(sys.argv[5]) if len(sys.argv) > 5 else 1024
    text = prompt_file.read_text(encoding="utf-8").strip() + "\n" + STYLE.read_text(encoding="utf-8").strip()
    wait_idle()
    started = time.time()
    pid = post("/prompt", {"prompt": workflow(text, seed, width, height, f"atlas/{out.stem}")})["prompt_id"]
    while time.time() - started < TIMEOUT_S:
        hist = get(f"/history/{pid}")
        if pid in hist:
            entry = hist[pid]
            if entry.get("status", {}).get("status_str") == "error":
                sys.exit(f"ComfyUI error: {json.dumps(entry['status'])[:800]}")
            images = [img for node in entry["outputs"].values() for img in node.get("images", [])]
            if images:
                img = images[0]
                src = OUTPUT_DIR / img["subfolder"] / img["filename"]
                out.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, out)
                print(f"{out} seed={seed} {time.time() - started:.0f}s")
                return
        time.sleep(POLL_S)
    sys.exit(f"timed out after {TIMEOUT_S}s waiting for {pid}")


if __name__ == "__main__":
    main()
