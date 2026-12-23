import type { DeviceConfigInput } from './config.mjs';

export function flashEsp32(
  options: {
    port: SerialPort;
    config: DeviceConfigInput;
    installFirmware: boolean;
    firmwareBase: string;
    confirmTransfer?: (from: string, to: string) => boolean | Promise<boolean>;
    beforeWrite: () => Promise<void>;
    onProgress: (percent: number) => void;
    onStatus: (message: string) => void;
  },
  tools: typeof import('esptool-js'),
): Promise<void>;
