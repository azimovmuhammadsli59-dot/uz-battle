/* Composite 3D Character Rigs & 4x4 Tactical Vehicle Builder + Limb Kinematics */
import * as THREE from 'three';

export function createCharacterRig({
  primaryColor = 0x3b82f6,
  accentColor = 0xf97316,
  visorColor = 0x38bdf8,
  toyStyle = false,
  weaponStyle = 'tactical',
  isZombie = false,
} = {}) {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isZombie ? 0x4d7c0f : primaryColor,
    roughness: toyStyle ? 0.32 : 0.48,
    metalness: toyStyle ? 0.08 : 0.35,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: isZombie ? 0x365314 : accentColor,
    roughness: 0.72,
    metalness: 0.15,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.8,
    metalness: 0.25,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: visorColor,
    roughness: 0.15,
    metalness: 0.85,
    emissive: isZombie ? 0xef4444 : visorColor,
    emissiveIntensity: isZombie ? 0.8 : 0.35,
  });

  // Pivoted bottom-center at y = 0
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Left & Right Legs (each with boot)
  const legGeo = new THREE.BoxGeometry(0.24, 0.72, 0.26);
  const bootGeo = new THREE.BoxGeometry(0.26, 0.16, 0.34);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.18, 0.76, 0);
  const leftLeg = new THREE.Mesh(legGeo, darkMat);
  leftLeg.position.y = -0.34;
  leftLeg.castShadow = true;
  const leftBoot = new THREE.Mesh(bootGeo, armorMat);
  leftBoot.position.set(0, -0.68, 0.04);
  leftBoot.castShadow = true;
  leftLegPivot.add(leftLeg, leftBoot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.18, 0.76, 0);
  const rightLeg = new THREE.Mesh(legGeo, darkMat);
  rightLeg.position.y = -0.34;
  rightLeg.castShadow = true;
  const rightBoot = new THREE.Mesh(bootGeo, armorMat);
  rightBoot.position.set(0, -0.68, 0.04);
  rightBoot.castShadow = true;
  rightLegPivot.add(rightLeg, rightBoot);

  // Torso + Vest + Backpack
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.4), bodyMat);
  torso.position.y = 1.16;
  torso.castShadow = true;

  const chestVest = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.48, 0.44), armorMat);
  chestVest.position.y = 1.24;
  chestVest.castShadow = true;

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.24), darkMat);
  backpack.position.set(0, 1.2, -0.28);
  backpack.castShadow = true;

  // Head + Helmet + Visor
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.76, 0);
  const head = new THREE.Mesh(
    toyStyle ? new THREE.SphereGeometry(0.26, 16, 12) : new THREE.BoxGeometry(0.42, 0.42, 0.42),
    bodyMat,
  );
  head.castShadow = true;
  const helmet = new THREE.Mesh(
    toyStyle ? new THREE.SphereGeometry(0.28, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55) : new THREE.BoxGeometry(0.46, 0.22, 0.46),
    armorMat,
  );
  helmet.position.y = toyStyle ? 0.03 : 0.14;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.08), visorMat);
  visor.position.set(0, 0.02, 0.21);
  headGroup.add(head, helmet, visor);

  // Arms + Held Weapon / Toy Tool
  const armGeo = new THREE.BoxGeometry(0.2, 0.64, 0.2);
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.46, 1.46, 0);
  const leftArm = new THREE.Mesh(armGeo, bodyMat);
  leftArm.position.y = -0.28;
  leftArm.castShadow = true;
  leftArmPivot.add(leftArm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.46, 1.46, 0);
  const rightArm = new THREE.Mesh(armGeo, bodyMat);
  rightArm.position.y = -0.28;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);

  // Weapon Mesh
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.52, 0.22);
  if (!isZombie) {
    const barrelLen = weaponStyle === 'sniper' ? 0.95 : weaponStyle === 'toy' ? 0.42 : 0.68;
    const gunBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.14, barrelLen),
      weaponStyle === 'toy' ? visorMat : darkMat,
    );
    gunBody.position.z = barrelLen * 0.35;
    const gunAccent = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.06, barrelLen * 0.45),
      armorMat,
    );
    gunAccent.position.set(0, 0.06, barrelLen * 0.22);
    weaponGroup.add(gunBody, gunAccent);
    rightArmPivot.add(weaponGroup);
  }

  bodyPivot.add(leftLegPivot, rightLegPivot, torso, chestVest, backpack, headGroup, leftArmPivot, rightArmPivot);

  // Soft contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  return {
    root,
    bodyPivot,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    headGroup,
    weaponGroup,
    isZombie,
    walkPhase: 0,
    emoteTimer: 0,
  };
}

export function animateCharacterRig(rig, { speed = 0, crouching = false, grounded = true, dt = 0.016 }) {
  const targetY = crouching ? -0.34 : 0;
  rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, targetY, 12, dt);

  if (rig.emoteTimer > 0) {
    rig.emoteTimer = Math.max(0, rig.emoteTimer - dt);
    rig.bodyPivot.rotation.y += dt * 10;
    rig.leftArmPivot.rotation.z = -2.2;
    rig.rightArmPivot.rotation.z = 2.2;
    return;
  }
  rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, 0, 10, dt);
  rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, 0, 10, dt);
  rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(rig.rightArmPivot.rotation.z, 0, 10, dt);

  if (!grounded) {
    rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, 0.45, 10, dt);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, -0.35, 10, dt);
    return;
  }

  if (speed > 0.3) {
    rig.walkPhase += dt * (speed * 1.45);
    const swing = Math.sin(rig.walkPhase) * 0.68;
    rig.leftLegPivot.rotation.x = swing;
    rig.rightLegPivot.rotation.x = -swing;
    rig.leftArmPivot.rotation.x = rig.isZombie ? -1.25 : -swing * 0.5;
    rig.rightArmPivot.rotation.x = rig.isZombie ? -1.25 : -0.95 + swing * 0.15;
  } else {
    rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, 0, 12, dt);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, 0, 12, dt);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, rig.isZombie ? -1.1 : 0, 12, dt);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, rig.isZombie ? -1.1 : -0.75, 12, dt);
  }
}

export function createVehicleRig(primaryColor = 0x4d7c0f) {
  const group = new THREE.Group();

  const chassisMat = new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.42, metalness: 0.4 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9, metalness: 0.08 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.8, transparent: true, opacity: 0.65 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.9 });

  // Lower chassis
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.72, 4.1), chassisMat);
  hull.position.y = 0.78;
  hull.castShadow = true;
  hull.receiveShadow = true;

  // Hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 1.3), chassisMat);
  hood.position.set(0, 1.08, 1.28);
  hood.castShadow = true;

  // Rollcage roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 1.9), frameMat);
  roof.position.set(0, 1.95, -0.35);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 0.08), glassMat);
  windshield.position.set(0, 1.56, 0.56);
  windshield.rotation.x = -0.26;

  // Pillars
  [
    [-0.95, 1.52, 0.48],
    [0.95, 1.52, 0.48],
    [-0.95, 1.52, -1.2],
    [0.95, 1.52, -1.2],
  ].forEach(([px, py, pz]) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8), frameMat);
    pillar.position.set(px, py, pz);
    group.add(pillar);
  });

  // Headlights
  [-0.75, 0.75].forEach((hx) => {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.1), lightMat);
    lamp.position.set(hx, 0.92, 2.06);
    group.add(lamp);
  });

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.36, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  [
    [-1.22, 0.52, 1.35],
    [1.22, 0.52, 1.35],
    [-1.22, 0.52, -1.35],
    [1.22, 0.52, -1.35],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    w.castShadow = true;
    wheels.push(w);
    group.add(w);
  });

  group.add(hull, hood, roof, windshield);
  return { group, wheels };
}
