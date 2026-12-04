# Delta VFD + ESP32 + Blynk + Website

This project uses exactly two Blynk datastreams:

| Virtual pin | Purpose | Datastream type | Suggested range |
|---|---|---|---|
| V0 | Motor ON/OFF | Integer | 0 to 1 |
| V1 | Frequency setpoint | Double | 0 to 50 Hz (confirm motor/VFD limit) |

The website has one motor ON/OFF button and one frequency slider. It has no website login. The Blynk device token is stored in the Node.js server environment, not in browser JavaScript.

## 1. Important safety and compatibility checks

- This firmware template assumes a Delta VFD-EL family drive using Modbus RTU register map 0x2000/0x2001.
- The user's previously discussed drive model was Delta VFD-EL VFD015EL21A. Confirm the label on the actual drive before using the code.
- Confirm the exact manual/revision and serial settings for the drive. Do not assume RJ45 pin numbers from another VFD model.
- Use a 3.3 V RS485 transceiver such as MAX3485/SP3485 with ESP32. Do not connect a 5 V MAX485 RO output directly to ESP32 RX.
- Never connect the VFD's mains/power terminals to ESP32 or RS485 pins.
- A website stop command, Blynk, ESP32 firmware, and Wi-Fi are not safety-rated. Install and test a physical hardwired emergency stop and suitable safety circuit. Keep the VFD's protective earth and motor wiring correct.
- First test with the motor mechanically safe, low frequency, and a qualified person supervising. Confirm direction and acceleration/deceleration behavior before normal use.

## 2. Blynk setup

Create a Blynk template and device for the VFD. Add these two datastreams:

### V0 — Motor ON/OFF
- Virtual Pin: V0
- Data type: Integer
- Min: 0
- Max: 1

### V1 — Frequency
- Virtual Pin: V1
- Data type: Double
- Min: 0
- Max: 50 (or a lower safe value for your motor)
- Unit: Hz

Copy the Template ID, Template Name, and device Auth Token into the ESP32 sketch. Copy the device Auth Token into the server `.env` file too. Do not publish either token.

## 3. ESP32 / RS485 wiring

The sketch defaults to:
- ESP32 GPIO16 (RX2) ← transceiver RO
- ESP32 GPIO17 (TX2) → transceiver DI
- ESP32 GPIO4 → transceiver DE and /RE (tied together)
- ESP32 3V3 → MAX3485 VCC
- ESP32 GND ↔ transceiver GND

On the isolated/drive side, connect transceiver A/B to the VFD RS485 A/B terminals according to the exact VFD manual and transceiver labeling. A/B naming can differ between vendors; if communication fails, verify polarity from the manuals rather than guessing. Use a suitable isolated RS485 interface where required by the installation environment.

## 4. VFD communication parameters

For the classic VFD-EL family, the manual describes:
- Pr.02.00 = 3: first master frequency command source via RS-485
- Pr.02.01 = 3: operation command source via RS-485 (keypad STOP/RESET enabled)
- Pr.09.00 = Modbus address (sketch default is 1)
- Pr.09.01 = baud rate (sketch default 9600)
- Pr.09.04 = protocol (sketch default 8-N-1 / Modbus RTU)

Check the drive's exact manual and set the matching address, baud and protocol. Do not change parameters while the motor is running. If the drive uses a different slave ID or serial format, update `VFD_SLAVE_ID`, `VFD_BAUD`, and `Serial2.begin(...)` in the sketch.

Classic VFD-EL communication register notes:
- 0x2000: operation command
- 0x2001: frequency command, XXX.XX Hz
- 0x2103: output frequency monitor, XXX.XX Hz

The command word in this sketch is intended for forward RUN and STOP on the classic VFD-EL register map. Verify it against the exact drive manual before enabling the motor.

## 5. Upload ESP32 firmware

Install Arduino IDE libraries:
- Blynk
- ModbusMaster

Select the correct ESP32 board and COM port. Open `firmware/delta_vfd_esp32.ino`, fill in Wi-Fi and Blynk credentials, verify pins and VFD communication settings, then upload. Open Serial Monitor at 115200 baud.

## 6. Run the website locally on Windows

Install Node.js 18 or later. Extract this project, open its folder in VS Code, then in the VS Code terminal run:

```powershell
npm install
Copy-Item .env.example .env
notepad .env
```

In `.env`, enter your VFD Blynk device token:
```env
BLYNK_AUTH_TOKEN=your_actual_device_token
BLYNK_BASE_URL=https://blynk.cloud
PORT=3000
MAX_FREQUENCY_HZ=50
MIN_FREQUENCY_HZ=0
```

Save the file, then run:
```powershell
npm start
```

Keep this terminal open. In Chrome visit:
- `http://localhost:3000`
- `http://localhost:3000/api/health`

The health endpoint should show `tokenConfigured: true`. If port 3000 is already occupied, stop the old Node process or set another PORT in `.env`.

## 7. Push to GitHub

Create a **Private** GitHub repository. From the project folder:

```powershell
git init
git add .
git commit -m "Initial Delta VFD controller"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

The `.gitignore` excludes `.env` and `node_modules`. Check that `.env` is not in the commit before pushing. Never put the Blynk token in `public/app.js`, `index.html`, or GitHub.

For later updates:
```powershell
git add .
git commit -m "Update VFD dashboard"
git push origin main
```

## 8. Deploy on Render

Create a Render **Web Service** connected to the GitHub repository:
- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`

Add environment variables in Render:
- `BLYNK_AUTH_TOKEN` = VFD device token
- `BLYNK_BASE_URL` = `https://blynk.cloud`
- `MAX_FREQUENCY_HZ` = `50` (set a safe approved maximum)
- `MIN_FREQUENCY_HZ` = `0`
- `NODE_ENV` = `production`

Render supplies the `PORT` variable automatically. Do not hardcode it.

## 9. How it works

Website -> Express backend -> Blynk External API -> Blynk datastream V0/V1 -> ESP32 -> RS485 -> VFD.

The website polls Blynk through the backend every 2.5 seconds. The website's status is the Blynk command state, not a confirmed physical motor-running feedback. The ESP32 reads the VFD output frequency locally for Serial Monitor diagnostics. This starter project does not create extra Blynk datastreams for feedback.

## 10. Important limitation

This is a starter integration. Before running a real motor, verify the exact drive model, serial connector pinout, parameter settings, register map, command words, motor nameplate frequency/current, and safe frequency limits. Cloud connectivity is not a substitute for local machine safety controls.
