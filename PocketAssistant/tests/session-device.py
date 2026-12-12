"""Foreground session lifecycle on a dedicated, unlocked English test emulator.

This test grants and revokes RECORD_AUDIO, which intentionally kills the test app.
"""
import time
from smoke import adb, find, tap, PACKAGE

def services():
    return adb("shell","dumpsys","activity","services",PACKAGE)

def listening():
    tap(find("Hands-free session…"))
    tap(find("START"))
    find("Listening locally · say “oh mighty computer”")
    assert "isForeground=true foregroundId=702" in services()

def stopped():
    for _ in range(10):
        if "WakeService}" not in services():
            return
        time.sleep(.5)
    raise AssertionError("Microphone service still registered")

adb("shell","pm","grant",PACKAGE,"android.permission.RECORD_AUDIO")
if int(adb("shell","getprop","ro.build.version.sdk").strip()) >= 33:
    adb("shell","pm","grant",PACKAGE,"android.permission.POST_NOTIFICATIONS")
adb("shell","am","start","-W","-n",PACKAGE+"/app.pocket.Main")
listening()
tap(find("Stop"))
stopped()
listening()
adb("shell","pm","revoke",PACKAGE,"android.permission.RECORD_AUDIO")
stopped()
print("PASS visible start, stop and permission revocation")
