/* Où lire la ville. Chaque version publiée par pipeline/20_publier.py a son propre dossier : une partie en cours continue de lire la sienne
   pendant que la carte est recalculée. Sans version publiée, on lit app/data. */
const v = await fetch('ville/version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
export const D = v?.v ? `ville/${v.v}/` : 'data/';
/* la version ouverte a-t-elle été effacée ? */
export const perimee = async () => !!v?.v && (await fetch('ville/version.json', { cache: 'no-store' }).then(r => r.json()).catch(() => v)).v !== v.v;
