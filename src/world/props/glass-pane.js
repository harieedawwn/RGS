// Shatterable architectural glass pane in a slim matte clay frame; bursts into pooled glass DEBRIS shards on first hit.
import * as THREE from 'three';
import { rbox, clayMat, clayGlassMat, shadowed } from './clay.js';

export const GLASS_PANE_CFG = {
  w: 0.92, h: 1.15, t: 0.018, frameW: 0.055, frameD: 0.075, footD: 0.36, footH: 0.04,
  shards: [7, 9], shardSpeed: [2.6, 5.8], area: 0.26,
};

export default {
  id: 'glass-pane',
  static: true,
  spawn(ctx, x, y, z, ry = 0, opts = {}) {
    const { phys, scene } = ctx, R = phys.RAPIER, c = GLASS_PANE_CFG;
    const w = opts.w ?? c.w, h = opts.h ?? c.h, t = opts.t ?? c.t, framed = opts.framed !== false;
    const fw = c.frameW, fd = c.frameD, baseY = framed ? c.footH : 0;
    const rot = { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };

    const root = new THREE.Group();
    root.name = 'prop_glass-pane';
    root.position.set(x, y, z);
    root.rotation.y = ry;
    scene.add(root);

    if (framed) {
      const fMat = clayMat();
      const frameBody = phys.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(rot));
      const addBar = (bx, by, bz, bw, bh, bd) => {
        const m = rbox(bw, bh, bd, 0.008, fMat); m.position.set(bx, by, bz); root.add(m);
        const col = phys.world.createCollider(
          R.ColliderDesc.cuboid(bw / 2, bh / 2, bd / 2).setTranslation(bx, by, bz).setCollisionGroups(phys.groups.world).setFriction(0.8),
          frameBody
        );
        phys.registry.set(col.handle, { mesh: root, surface: 'clay', body: frameBody });
      };
      addBar(0, c.footH / 2, 0, w + fw * 2 + 0.08, c.footH, c.footD);                // stable foot base
      addBar(-w / 2 - fw / 2, baseY + h / 2, 0, fw, h + fw, fd);                     // left stile
      addBar(w / 2 + fw / 2, baseY + h / 2, 0, fw, h + fw, fd);                      // right stile
      addBar(0, baseY + h + fw / 2, 0, w + fw * 2, fw, fd);                          // top rail
    }

    const paneY = baseY + h / 2;
    const paneMesh = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, t), clayGlassMat(0.36)));
    paneMesh.name = 'glassPane_sheet';
    paneMesh.position.set(0, paneY, 0);
    root.add(paneMesh);

    const paneBody = phys.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y + paneY, z).setRotation(rot));
    let broken = false;
    const onHit = ({ point, dir, audio }) => {
      if (broken) return { skipImpulse: true, skipDecal: true, skipSound: true };
      broken = true;
      paneMesh.visible = false;
      paneBody.setEnabled(false);
      const count = c.shards[0] + ((Math.random() * (c.shards[1] - c.shards[0] + 1)) | 0);
      phys.debris?.spawnBurst({ pos: point, dir, count, kind: 'glass', speed: c.shardSpeed, spread: 0.9, scale: 1.2, area: c.area });
      audio?.play('glassShatter', { pos: point });
      return { skipImpulse: true, skipDecal: true, skipSound: true };
    };
    const paneCol = phys.world.createCollider(
      R.ColliderDesc.cuboid(w / 2, h / 2, t / 2).setCollisionGroups(phys.groups.props),
      paneBody
    );
    phys.registry.set(paneCol.handle, { mesh: paneMesh, surface: 'glass', body: paneBody, onHit });

    phys.addReset(() => {
      broken = false;
      paneMesh.visible = true;
      paneBody.setEnabled(true);
    });
    return root;
  },
};
