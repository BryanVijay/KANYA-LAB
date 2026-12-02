"""Local speech adapter adapted from PrintBolo's Faster-Whisper pipeline."""
import base64
import io
import json
import re
import sys
import unicodedata

import av
import numpy as np
from faster_whisper import WhisperModel

SAMPLE_RATE = 16000
MAX_SECONDS = 20
MAX_BYTES = 2 * 1024 * 1024
KANNADA_SCRIPT = {
    code: code + 0x380
    for code in range(0x900, 0x980)
    if unicodedata.name(chr(code + 0x380), "").startswith("KANNADA")
}


class AudioError(ValueError):
    pass


def decode(audio):
    # Decode the recorded browser container directly from memory.
    chunks = []
    sample_count = 0
    try:
        with av.open(io.BytesIO(audio)) as container:
            if not container.streams.audio:
                raise AudioError("No audio stream was captured.")
            resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
            for frame in container.decode(audio=0):
                for chunk in resampler.resample(frame):
                    sample_count += chunk.samples
                    if sample_count > MAX_SECONDS * SAMPLE_RATE:
                        raise AudioError("The recording was too long.")
                    chunks.append(chunk.to_ndarray().reshape(-1))
            for chunk in resampler.resample(None):
                sample_count += chunk.samples
                if sample_count > MAX_SECONDS * SAMPLE_RATE:
                    raise AudioError("The recording was too long.")
                chunks.append(chunk.to_ndarray().reshape(-1))
    except AudioError:
        raise
    except (OSError, ValueError, av.FFmpegError) as exc:
        raise AudioError("The recording could not be decoded.") from exc
    if sample_count < 3200:
        raise AudioError("The recording was too short. Speak, then tap Finish.")
    pcm = np.concatenate(chunks).astype(np.float32) / 32768
    if float(np.max(np.abs(pcm))) < 0.001:
        raise AudioError("No audible speech was detected.")
    return pcm


def send(message):
    print(json.dumps(message, ensure_ascii=False), flush=True)


def main():
    model = WhisperModel(
        sys.argv[1], device="cpu", compute_type="int8",
        local_files_only=True, cpu_threads=4,
    )
    send({"ready": True})

    for line in sys.stdin:
        request = json.loads(line)
        request_id = request["id"]
        try:
            language = request["language"]
            audio = base64.b64decode(request["audio"], validate=True)
            if language not in ("en", "kn", "hi") or not 0 < len(audio) <= MAX_BYTES:
                raise AudioError("The recording or language was invalid.")
            # On this cached model, the Devanagari decoder preserves Kannada sounds
            # better than the native Kannada decoder. Render them in Kannada script.
            options = {"language": "hi", "temperature": (0.0, 0.2, 0.4), "no_repeat_ngram_size": 5} \
                if language == "kn" else {"language": language}
            segments, _ = model.transcribe(
                decode(audio), task="transcribe", vad_filter=True, beam_size=3,
                condition_on_previous_text=False, **options,
            )
            text = " ".join(segment.text.strip() for segment in segments if segment.text.strip())
            if not any(char.isalnum() for char in text):
                raise AudioError("No intelligible speech was detected. Please try again.")
            if language == "kn":
                text = text.translate(KANNADA_SCRIPT)
            if re.search(r"(.{2,12})\1{5,}", text):
                raise AudioError("The transcript was unclear. Try a shorter question or type it.")
            send({"id": request_id, "text": text})
        except AudioError as exc:
            send({"id": request_id, "error": str(exc), "status": 422})
        except Exception as exc:
            print(f"Speech recognition failed ({type(exc).__name__}).", file=sys.stderr)
            send({"id": request_id, "error": "Local transcription failed. Please try again.", "status": 503})
        finally:
            audio = b""
            line = ""
            request = None


if __name__ == "__main__":
    main()
