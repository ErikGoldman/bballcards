/* Omit that keeps a union a union, so each variant loses the keys separately. */
export type DistributiveOmit<U, K extends PropertyKey> = U extends unknown ? Omit<U, K> : never;
