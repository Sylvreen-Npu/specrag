import type { SpecPage } from "./types";

export interface SampleSpecSeed {
  id: string;
  title: string;
  filename: string;
  category: string;
  summary: string;
  pages: SpecPage[];
}

export const SAMPLE_SPECS: SampleSpecSeed[] = [
  {
    id: "esp32-wroom-32-spec",
    title: "ESP32-WROOM-32 Hardware & Pinout Spec",
    filename: "esp32-wroom-32-datasheet-excerpt.pdf",
    category: "Embedded / MCU",
    summary:
      "Electrical characteristics, strapping pins, ADC1/ADC2 Wi-Fi constraints, brownout thresholds, and deep-sleep power budgeting.",
    pages: [
      {
        pageNumber: 1,
        text: `# 1. Power Supply & Brownout Protection
The ESP32-WROOM-32 module operates at a supply voltage of 3.0V to 3.6V (recommended 3.3V nominal). During Wi-Fi TX bursts (802.11b/g/n), peak current draw can spike up to 500 mA for short durations.
A voltage regulator rated for at least 500 mA (1A recommended, e.g., AMS1117-3.3 or AP2112K with sufficient decoupling) is mandatory. Place a 10 uF bulk electrolytic or tantalum capacitor and a 0.1 uF ceramic decoupling capacitor close to the 3V3 and GND pins.

## 1.1 Brownout Detector (BOD) Resets
If the 3.3V rail dips below 2.43V (+/- 0.05V default threshold) during Wi-Fi calibration or radio transmit, the internal Brownout Detector triggers an immediate hardware reset with serial log: "Brownout detector was triggered".
Common root causes include weak USB cables, breadboard contact resistance, under-rated LDO regulators, or missing bulk capacitance across VDD and GND.`,
      },
      {
        pageNumber: 2,
        text: `# 2. Boot Strapping Pins & Flash Interface
ESP32 samples five strapping pins on power-on or EN reset to determine boot mode and flash voltage:
- GPIO0: Must be HIGH (1) for normal SPI Flash boot; pulled LOW (0) enters UART Download Bootloader mode. Avoid attaching strong external pull-downs or heavy loads to GPIO0.
- GPIO2: Must be LOW or floating during download mode; must not be pulled HIGH externally if flashing fails.
- GPIO12 (MTDI): Controls internal VDD_SDIO flash voltage. LOW selects 3.3V flash (standard); HIGH selects 1.8V flash and will cause flash read failure ("invalid header: 0xffffffff") on 3.3V modules. Never connect external pull-up resistors to GPIO12.
- GPIO15 (MTDO): Controls ROM boot log output on UART0.
- GPIO6 to GPIO11: Internally connected to the SPI flash memory on ESP32-WROOM-32. Do not use GPIO6-GPIO11 for external sensors or displays; doing so causes immediate Watchdog resets or flash corruption.`,
      },
      {
        pageNumber: 3,
        text: `# 3. ADC Channels & Wi-Fi Coexistence
ESP32 integrates two 12-bit SAR ADCs:
- ADC1 (8 channels): GPIO32, GPIO33, GPIO34, GPIO35, GPIO36 (VP), GPIO39 (VN). Safe to use concurrently with Wi-Fi and Bluetooth.
- ADC2 (10 channels): GPIO0, GPIO2, GPIO4, GPIO12, GPIO13, GPIO14, GPIO15, GPIO25, GPIO26, GPIO27.
CRITICAL CONSTRAINT: ADC2 is shared with the Wi-Fi radio driver. Calling analogRead() or adc2_get_raw() on any ADC2 pin while Wi-Fi is active returns ESP_ERR_TIMEOUT or invalid saturated values (4095). Always wire analog sensors such as MQ135 or soil moisture probes to ADC1 pins (GPIO32-GPIO39).
Note that GPIO34, GPIO35, GPIO36, and GPIO39 are input-only pins and do not possess internal pull-up or pull-down resistors.

## 3.1 Deep Sleep & Wakeup Current
In Deep-Sleep mode with ULP coprocessor off, current drops to ~10 uA (module bare) or ~150 uA on dev boards with USB-UART bridges. Configure esp_sleep_enable_timer_wakeup() for periodic telemetry nodes.`,
      },
    ],
  },
  {
    id: "mq135-dht22-calibration",
    title: "MQ135 & DHT22 Sensor Calibration Guide",
    filename: "aqi-sensors-calibration-spec.pdf",
    category: "Sensors / AQI",
    summary:
      "MQ135 heater preheat burn-in, R0 clean-air baseline calculation, voltage dividers for 3.3V MCUs, and DHT22 timing & checksum troubleshooting.",
    pages: [
      {
        pageNumber: 1,
        text: `# 1. MQ135 Gas Sensor Electrical & Preheat Spec
The MQ135 SnO2 gas sensor detects NH3, NOx, alcohol, benzene, smoke, and CO2 equivalents. Its internal heater coil requires 5.0V +/- 0.1V at roughly 150 mA (800 mW). Do not power the MQ135 heater from a microcontroller 3.3V regulator pin.

## 1.1 Burn-In & Stabilization
Brand-new MQ135 modules require a 24 to 48 hour continuous preheat burn-in before baseline R0 calibration. On every cold boot, allow at least 2 to 3 minutes of warm-up before trusting readings; initial readings during heater warm-up drift sharply downward as sensor resistance Rs stabilizes.

## 1.2 5V-to-3.3V ADC Level Shifting
Because the MQ135 analog output (AOUT) swings up to 5.0V when powered at 5V, connecting AOUT directly to an ESP32 3.3V ADC pin risks clipping above 3.3V and damaging the GPIO. Use a resistor voltage divider (for example, R1 = 10 kOhm top, R2 = 20 kOhm bottom) to scale 5V down to 3.33V max.`,
      },
      {
        pageNumber: 2,
        text: `# 2. R0 Clean-Air Calibration & PPM Curve
Sensor resistance Rs is calculated from raw ADC voltage Vrl:
Rs = ((Vc - Vrl) / Vrl) * RL
where Vc is circuit loop voltage and RL is load resistance (typically 1 kOhm to 20 kOhm on breakout boards; verify physical SMD resistor labeled 102 = 1 kOhm or 103 = 10 kOhm).
In clean outdoor air (~400 ppm CO2 baseline), MQ135 exhibits Rs / R0 = 3.6. Solve R0 = Rs / 3.6 after stabilization and store R0 in NVS/EEPROM.
Gas concentration is approximated via log-log curve:
PPM = a * pow(Rs / R0, b)
Temperature and relative humidity shift SnO2 conductivity; apply temperature/humidity compensation using DHT22 readings when ambient humidity exceeds 75% RH.`,
      },
      {
        pageNumber: 3,
        text: `# 3. DHT22 (AM2302) Timing & NaN Troubleshooting
DHT22 uses a proprietary single-wire digital protocol with microsecond-level pulse widths (26-28 us for bit '0', 70 us for bit '1').
Minimum sampling interval: 2.0 seconds (0.5 Hz). Polling faster than once every 2 seconds causes sensor lockup or NaN readings.

## 3.1 Pull-Up Resistor & Wiring Rules
A 4.7 kOhm to 10 kOhm pull-up resistor between DATA and VCC (3.3V) is required. Long unshielded cables (> 1 meter) add parasitic capacitance that rounds rising edges and triggers checksum failures; reduce pull-up to 4.7 kOhm and add a 100 nF decoupling capacitor across DHT22 VCC-GND.
If DHT22 consistently returns NaN:
1. Verify sampling delay >= 2200 ms.
2. Check 4.7k-10k pull-up on DATA line.
3. Disable interrupts briefly during the 40-bit read window so Wi-Fi/RTOS task switches do not corrupt bit timing.`,
      },
    ],
  },
  {
    id: "iot-mqtt-network-playbook",
    title: "IoT MQTT & Network Troubleshooting Playbook",
    filename: "mqtt-v5-network-playbook.pdf",
    category: "Networking / Cloud",
    summary:
      "MQTT QoS trade-offs, keep-alive timeouts, TLS certificate errors, exponential backoff, and packet-loss diagnostics.",
    pages: [
      {
        pageNumber: 1,
        text: `# 1. MQTT Quality of Service (QoS) & Keep-Alive
MQTT defines three QoS delivery guarantees:
- QoS 0 (At most once): Fire-and-forget TCP send. Lowest latency and bandwidth; suitable for high-frequency telemetry (e.g., 1 Hz sensor streams) where occasional dropped frames are acceptable.
- QoS 1 (At least once): Uses PUBACK handshake; guarantees delivery but may deliver duplicates on reconnect. Receivers must handle idempotency using message IDs or timestamps.
- QoS 2 (Exactly once): Four-part handshake (PUBLISH, PUBREC, PUBREL, PUBCOMP); highest latency, rarely recommended on constrained microcontrollers.

## 1.1 Keep-Alive & Half-Open Sockets
The CONNECT packet specifies a Keep-Alive interval (recommended 30 to 60 seconds for cellular/Wi-Fi IoT). If no control packet flows within 1.5x Keep-Alive, the broker closes the session and publishes the client's Last Will and Testament (LWT).`,
      },
      {
        pageNumber: 2,
        text: `# 2. Reconnect Storms & Exponential Backoff
When Wi-Fi APs reboot or brokers restart, thousands of devices attempting immediate 1-second reconnect loops cause a thundering-herd reconnect storm.
Always implement truncated exponential backoff with jitter:
delay = min(maxDelay, baseDelay * 2^attempt) + randomJitter(0..1000 ms)
Recommended parameters: baseDelay = 1000 ms, maxDelay = 60000 ms.
Always assign unique Client IDs per device (e.g., chip MAC suffix). Two devices connecting with the same Client ID cause the broker to repeatedly kick the older connection in an infinite disconnect loop (rc=5 or abrupt EOF).`,
      },
      {
        pageNumber: 3,
        text: `# 3. TLS Handshake Failures & Network Diagnostics
On TLS port 8883, common failure codes include:
- Certificate verification failed (-0x2700 / X509): Almost always caused by missing Root CA chain OR unsynchronized device system clock (RTC stuck at 1970-01-01 before NTP sync). Always run SNTP time sync before initializing TLS sockets.
- Connection refused (ECONNREFUSED / rc=-2): Broker port blocked by firewall, wrong listener port (1883 plain vs 8883 TLS), or broker bound to 127.0.0.1 instead of 0.0.0.0.
- Frequent disconnects with Wi-Fi RSSI < -82 dBm: Signal fade causes TCP retransmissions to exceed socket timeout. Improve antenna clearance, lower TX power only if near AP, or buffer readings locally in ring buffer / LittleFS during outages.`,
      },
    ],
  },
];
