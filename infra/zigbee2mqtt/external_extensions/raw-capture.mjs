function serializeValue(value) {
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(value)) {
    return {type: 'Buffer', data: value.toString('base64')};
  }
  if (value instanceof Uint8Array) {
    return {type: 'Buffer', data: Buffer.from(value).toString('base64')};
  }
  if (Array.isArray(value)) return value.map((item) => serializeValue(item));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = serializeValue(item);
    return out;
  }
  return value;
}

export function mapDeviceMessage(message, eventId, receivedAt) {
  const device = message.device;
  const endpoint = message.endpoint;
  return {
    eventId,
    receivedAt,
    device: typeof device === 'string' ? device : device?.ieeeAddr ?? device?.ieee_address ?? null,
    endpoint: typeof endpoint === 'number' ? endpoint : endpoint?.ID ?? endpoint?.id ?? null,
    cluster: message.cluster ?? null,
    type: message.type ?? null,
    data: serializeValue(message.data ?? null),
    rawData: serializeValue(message.meta?.rawData ?? message.rawData ?? null),
  };
}

export class RawCapture {
  constructor(
    _zigbee,
    mqtt,
    _state,
    _publishEntityState,
    eventBus,
    _enableDisableExtension,
    _restartCallback,
    _addExtension,
    _settings,
    logger,
  ) {
    this.mqtt = mqtt;
    this.eventBus = eventBus;
    this.logger = logger;
    this.eventId = 0;
  }

  start() {
    this.logger?.info('RawCapture hört auf deviceMessage');
    this.eventBus.onDeviceMessage(this, (data) => {
      this.eventId += 1;
      const mapped = mapDeviceMessage(data, this.eventId, new Date().toISOString());
      return this.mqtt.publish('raw', JSON.stringify(mapped), {});
    });
  }

  stop() {
    this.eventBus.removeListeners(this);
  }
}

export default RawCapture;
