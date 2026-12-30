import { useCallback, useState } from 'react';
import type { RealmLand } from '../realms';
import type { Flash, WeatherSystem } from './WeatherSystem';
import { QUALITY, type Quality } from '../store/settingsStore';
import { Environment } from './Environment';
import { Lighting } from './Lighting';
import { Props, type PropField } from './Props';
import { Terrain } from './Terrain';

interface Props3D { land: RealmLand; weather: WeatherSystem; quality: Quality; focus: { x: number; y: number; z: number }; stagePulse: { value: number }; paused: () => boolean; onFlash(f: Flash): void; onField?(f: PropField): void }
/** A complete realm: sky and light, land, buildings, plants, water and weather. */
export function World({ land, weather, quality, focus, stagePulse, paused, onFlash, onField }: Props3D) {
  const q = QUALITY[quality], [field, setField] = useState<PropField | null>(null), ready = useCallback((f: PropField) => { setField(f); onField?.(f); }, [onField]);
  return <>
    <Lighting realm={land.realm} weather={weather} shadow={q.shadow} focus={focus} onFlash={onFlash} paused={paused} />
    <Terrain land={land} detail={q.lod} /><Props land={land} range={q.props * q.far} shadows onReady={ready} />
    <Environment land={land} weather={weather} grassCount={q.grass} rain={Math.round(2600 * q.weather)} field={field} focus={focus} stagePulse={stagePulse} clouds={quality !== 'low'} />
  </>;
}
