import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';

/** Bloom for the fairy lights, a soft vignette and a whisper of film grain. */
export function Effects({ tier }: { tier: 'high' | 'medium' }) {
  return (
    <EffectComposer multisampling={tier === 'high' ? 4 : 2} enableNormalPass={false}>
      <Bloom mipmapBlur intensity={0.75} luminanceThreshold={1} luminanceSmoothing={0.2} radius={0.75} levels={tier === 'high' ? 7 : 5} />
      <Vignette offset={0.28} darkness={0.62} />
      <Noise opacity={tier === 'high' ? 0.035 : 0.02} blendFunction={BlendFunction.OVERLAY} premultiply />
      <ToneMapping mode={ToneMappingMode.AGX} />
    </EffectComposer>
  );
}
