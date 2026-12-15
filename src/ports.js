// Géométrie locale en mètres. Les bassins et quais suivent le trait de côte
// OSM. Les emplacements des pontons flottants et anneaux sont décoratifs.
export function ports(g, shore) {
  let seed = 593;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function basin(origin, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const world = (u, v) => [origin[0] + u * c - v * s, origin[1] + u * s + v * c];
    function row(u, v, length, heading, maxScale, sides, floating = true, start = 0) {
      const along = Math.cos(heading), across = Math.sin(heading);
      const at = (t, d) => world(u + t * along - d * across, v + t * across + d * along);
      const yaw = -angle - heading;
      if (floating) {
        const [x, z] = at(length / 2, 0);
        g.add("box", x, .29, z, length, .88, 3.2, "#5a6364", yaw);
        g.add("box", x, .81, z, length, .19, 3.4, "#ceb394", yaw);
        for (let t = 5; t < length; t += 12) {
          const [px, pz] = at(t, 0);
          g.add("box", px, 1.28, pz, .48, .85, .56, "#ebe8db", yaw);
          g.add("box", px, 1.71, pz, .52, .13, .59, "#365776", yaw);
        }
      }
      const n = Math.floor((length - start) / (maxScale * 6.6 + 1.5));
      for (const side of sides) {
        for (let i = 0; i < n; i++) {
          if (random() < .08) continue;
          const size = maxScale * (.73 + .27 * random());
          const offset = (floating ? 2.4 : 1.5) + 11.5 * size;
          const [x, z] = at(start + (i + .5) * (length - start) / n, side * offset);
          g.yacht(x, z, size, yaw + (side < 0 ? Math.PI : 0));
        }
      }
    }
    return row;
  }

  // Port Hercule, depuis l'angle nord de la darse. Le chenal à l'est
  // reste ouvert entre les deux digues. Les grands yachts longent les quais.
  const hercule = basin(shore[403], .465);
  hercule(-52, 102, 222, 0, 1.18, [-1, 1], true, 27);
  hercule(46, 187, 165, 0, 1.35, [-1, 1]);
  hercule(48, 276, 136, 0, 1.05, [-1, 1]);
  hercule(6, 1, 202, .033, 1.66, [1], false);
  hercule(230, 21, 107, .01, 1.32, [1], false);
  hercule(351, 63, 103, Math.PI / 2, 1.79, [1], false);
  hercule(124, 439, 237, -.096, 1.98, [-1], false);
  hercule(-28, 341, 101, 0, .87, [-1, 1], true, 3);

  // Fontvieille, au pied du Rocher. Gabarit réduit dans l'arrière-port.
  const fontvieille = basin(shore[104], .57);
  fontvieille(-19, -6, 60, -Math.PI / 2, .71, [-1, 1], true, 7);
  fontvieille(33, -10, 57, -Math.PI / 2, .8, [-1, 1], true, 5);
  fontvieille(-1, 40, 89, 0, .85, [-1, 1], true, 1);
  fontvieille(-1, 98, 166, 0, .91, [-1, 1], true, 50);
  fontvieille(60, 154, 150, 0, .99, [-1], false);
  fontvieille(312, 107, 82, Math.PI / 2 + .08, 1.21, [1], false);

  // Mouillages espacés au large du Larvotto.
  for (let i = 0; i < 21; i++)
    g.yacht(155 + i * 65, 305 + random() * 360, 1.1 + random(), random() * Math.PI * 2);
}
