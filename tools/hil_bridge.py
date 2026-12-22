#!/usr/bin/env python3
"""
NCDTL CubeSat Digital Twin — Local FlatSat HIL WebSocket Bridge
================================================================
Bridges a USB/UART FlatSat OBC (newline-delimited JSON) — or a built-in
mock stream (--sim) — to the dashboard's Operational Twin WebSocket endpoint
at ws://localhost:8765, and echoes bidirectional telecommands (ACK/NACK).

Quick start (requires `websockets`; add `pyserial` only for real UART hardware):
    pip install websockets pyserial
    python tools/hil_bridge.py --sim
    python tools/hil_bridge.py --port COM5 --baud 115200
"""

import argparse
import asyncio
import json
import math
import random
import time

try:
    import websockets
except ImportError as exc:
    raise SystemExit("Install websockets first: pip install websockets") from exc


async def handle_client(ws, args):
    print(f"[HIL] Dashboard connected: {ws.remote_address}")
    ser = None
    if not args.sim:
        try:
            import serial
        except ImportError as exc:
            raise SystemExit("Install pyserial for UART mode: pip install pyserial") from exc
        ser = serial.Serial(args.port, args.baud, timeout=0.5)
        print(f"[HIL] Opened serial port {args.port} @ {args.baud} baud")

    safe_mode = False

    async def recv_commands():
        nonlocal safe_mode
        async for raw in ws:
            try:
                pkt = json.loads(raw)
            except json.JSONDecodeError:
                continue
            cmd = pkt.get("cmd", "")
            seq = pkt.get("seq", 0)
            if cmd == "SET_SAFE":
                safe_mode = True
            elif cmd == "CLEAR_SAFE":
                safe_mode = False
            if ser is not None:
                ser.write((raw.strip() + "\n").encode("utf-8"))
            ack = {
                "type": "TC_ACK",
                "seq": seq,
                "cmd": cmd,
                "status": "ACK",
                "safe_mode": safe_mode,
                "utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }
            await ws.send(json.dumps(ack))
            print(f"[TC] seq={seq} cmd={cmd} -> ACK (safe={safe_mode})")

    async def send_telemetry():
        t = 0
        while True:
            if ser is not None:
                line = await asyncio.to_thread(ser.readline)
                if line:
                    text = line.decode("utf-8", errors="ignore").strip()
                    if text.startswith("{"):
                        await ws.send(text)
            else:
                # Representative FlatSat mock telemetry (1 Hz)
                soc = 79.0 - (4.5 if safe_mode else 0.0) + 2.2 * math.sin(t / 40.0) + random.uniform(-0.3, 0.3)
                temp = 20.5 + 3.0 * math.sin(t / 65.0) + random.uniform(-0.4, 0.4)
                pointing = 0.4 + (1.4 if safe_mode else 0.15) * abs(math.sin(t / 18.0))
                rssi = -104.0 + 3.5 * math.sin(t / 25.0) + random.uniform(-0.9, 0.9)
                await ws.send(json.dumps({
                    "soc_pct": round(soc, 2),
                    "structure_C": round(temp, 2),
                    "pointing_deg": round(pointing, 3),
                    "rssi_dBm": round(rssi, 2),
                    "safe": safe_mode,
                }))
                t += 1
                await asyncio.sleep(1.0)

    try:
        await asyncio.gather(recv_commands(), send_telemetry())
    finally:
        if ser is not None:
            ser.close()
        print("[HIL] Client disconnected.")


async def main():
    parser = argparse.ArgumentParser(description="NCDTL FlatSat WebSocket HIL Bridge")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--ws-port", type=int, default=8765)
    parser.add_argument("--port", default="COM5", help="Serial port (e.g. COM5 or /dev/ttyUSB0)")
    parser.add_argument("--baud", type=int, default=115200)
    parser.add_argument("--sim", action="store_true", help="Stream mock FlatSat telemetry without UART hardware")
    args = parser.parse_args()

    mode = "MOCK FLATSAT" if args.sim else f"UART {args.port}@{args.baud}"
    print(f"[HIL] Listening on ws://{args.host}:{args.ws_port} ({mode})")
    async with websockets.serve(lambda ws: handle_client(ws, args), args.host, args.ws_port):
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())
