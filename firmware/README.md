# Feeder

An ESP32 that checks Supabase every 2 s and reacts to every shelter:

| What happened | LCD | Servo |
|---|---|---|
| A donation | Blinks twice, shows the shelter and the amount | Drops a portion, if the pet can still eat today |
| An adoption | Blinks 8 times, shows the pet | Stays still |

The RGB LED is dim blue when ready, dim red without Wi-Fi, amber for a donation, green while feeding, and many colors for an adoption.

News from before it was turned on is never announced.

## Wiring

| Part | Wire | ESP32 |
|---|---|---|
| LCD1602 (I2C) | VCC | 5V / VIN |
| | GND | GND |
| | SDA | GPIO 21 |
| | SCL | GPIO 22 |
| Servo | red | 5V / VIN, or better an external 5V supply |
| | brown | GND |
| | orange or yellow (signal) | GPIO 13 |
| RGB LED (common cathode) | - | GND |
| | R / G / B | GPIO 25 / 26 / 27, each through a 220-330 Ω resistor |

With an external supply, join its GND to the ESP32's GND. If the board resets when the servo moves, the servo is taking too much current: use the external supply.

The LCD is optional: without it, the feeder still works.

## Upload

1. `feeder/secrets.h` (git-ignored) must define `WIFI_SSID`, `WIFI_PASS`, `SUPABASE_URL`, `SUPABASE_KEY` and `FEEDER_TOKEN`. The ESP32 only joins 2.4 GHz networks.
2. Open `feeder/feeder.ino` in Arduino IDE (it needs the LiquidCrystal I2C library).
3. Tools → Board → **ESP32 Dev Module**, and pick the port.
4. Upload. If it stays on "Connecting...", hold the BOOT button.
5. The LCD shows "Plato Lleno / WiFi OK, listo". The Serial Monitor (115200) shows each feeding.

Or from the project folder:

```sh
CLI="/Applications/Arduino IDE.app/Contents/Resources/app/lib/backend/resources/arduino-cli"
"$CLI" board list
"$CLI" compile --fqbn esp32:esp32:esp32 firmware/feeder
"$CLI" upload --fqbn esp32:esp32:esp32 -p /dev/cu.usbserial-XXXX firmware/feeder
```

## Adjust the portion

At the top of `feeder.ino`:

- `SERVO_OPEN_MS`: how long it stays open. Longer means more food.
- `SERVO_OPEN_DEG` / `SERVO_CLOSED_DEG`: the two positions. Swap them if it opens the wrong way.

Keep the whole portion well under a minute: past that, the database marks the feeding as failed.

## If the hardware fails

```sh
node --env-file=.env.local scripts/feeder-sim.mjs
```

Unplug the ESP32 first: each feeding goes to whichever asks first.

## Test the logic without the board

```sh
c++ -std=c++17 -Ifirmware/test firmware/test/logic_test.cpp -o /tmp/logic_test && /tmp/logic_test
```
