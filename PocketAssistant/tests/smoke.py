"""Run against one unlocked English-language Android test device via adb."""
import os
import re
import subprocess
import time
import xml.etree.ElementTree as ET

ADB = os.environ.get("ADB", "adb")
PACKAGE = "app.pocket.privateassistant"


def adb(*args):
    return subprocess.check_output([ADB, *args], text=True, timeout=90)


def nodes():
    adb("shell", "uiautomator", "dump", "/data/local/tmp/pocket-ui.xml")
    return ET.fromstring(adb("shell", "cat", "/data/local/tmp/pocket-ui.xml")).iter("node")


def find(label=None, widget=None):
    for attempt in range(4):
        for node in nodes():
            if label and node.get("text") == label or widget and node.get("class") == widget:
                return node
        time.sleep(1)
    raise AssertionError(label or widget)


def tap(node):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))


if __name__ == "__main__":
    launch = adb("shell", "am", "start", "-W", "-a", "android.intent.action.MAIN",
                 "-c", "android.intent.category.LAUNCHER", "-n", PACKAGE + "/app.pocket.Main")
    assert "Status: ok" in launch, launch
    find("Microphone idle")
    tap(find(widget="android.widget.EditText"))
    adb("shell", "input", "text", "Explain%smemory")
    tap(find("Send"))
    find("Choose a local folder for memory. Each approved task or note becomes a text file you can open outside the app.")
    tap(find("Stop"))
    find("Stopped")
    print("PASS launcher → typed question → local answer → Stop")
