export function snapshot(mountBatch, value) {
    return { kind: 'ehl-snapshot', mountBatch, value };
}
