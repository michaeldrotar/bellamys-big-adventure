import * as THREE from 'three';

// Jinglewood's breeze circles the planet around this axis.
const AXIS = new THREE.Vector3(0.3, 1, -0.2).normalize();

// Which way the breeze blows along the ground at `dir`.
export const breezeAt = (dir, out = new THREE.Vector3()) => out.crossVectors(AXIS, dir).normalize();
