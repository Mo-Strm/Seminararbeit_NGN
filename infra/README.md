# Labor

Dieser Ordner startet den Laborbroker für den Würfelversuch. Den laufenden Home-Assistant-Container lässt er unverändert.

## Broker prüfen

```sh
node infra/check-broker.mjs
```

Der Befehl legt beim ersten Mal ein Passwort unter `infra/secrets/` an, speichert die Mosquitto-Passwortdatei im Docker-Volume und prüft die retained Nutzlast `ngn-lab-ping-2026-12-07` auf `ngn/lab/health` vor und nach einem Neustart. Das Passwort gibt er nicht aus.

## Status

```sh
docker compose -f infra/compose.yaml ps
```

Zigbee2MQTT 2.14.4 läuft mit dem ConBee III. Start, nachdem der Stick per usbipd an WSL hängt und `ftdi_sio` geladen ist:

```sh
wsl -d docker-desktop -- modprobe ftdi_sio
node infra/start-coordinator.mjs
node infra/read-bridge-state.mjs
```

`start-coordinator.mjs` setzt den Gerätepfad `/dev/ttyUSB0` und liest das MQTT-Passwort aus `infra/secrets/`. Es gibt das Passwort nicht aus. Der Container sieht den Stick als `/dev/conbee`. Ohne gesetztes `NGN_CONBEE_DEVICE` verweigert `docker compose -f infra/compose.yaml -f infra/compose.coordinator.yaml config` die Konfiguration. Der Broker-Start lädt diese zweite Datei nicht.

## Geräteprüfung

```sh
node infra/lab-status.mjs
```

Der Befehl liest die angeschlossenen seriellen Geräte und wertet nur einen ConBee III als Koordinator. Der CH340 an COM9 bleibt unbenutzt.
