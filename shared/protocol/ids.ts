/** Length limits of the random ids the browser generates. Shared so the client and the server schema agree. */
export const DEVICE_ID_LENGTH = { MIN: 16, MAX: 64 } as const;

const DEVICE_ID_PATTERN = new RegExp(`^[A-Za-z0-9_-]{${DEVICE_ID_LENGTH.MIN},${DEVICE_ID_LENGTH.MAX}}$`);

export const isValidDeviceId = (value: unknown): value is string => typeof value === "string" && DEVICE_ID_PATTERN.test(value);
