import { Color, DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, ShaderMaterial, Vector2, Vector3, type Material } from 'three'
import { MAP } from '../data/world'

/** Shared by every patched material. */
export const U = { time: { value: 0 }, focus: { value: new Vector3() }, eye: { value: new Vector3() } }

/** Dissolves scenery that stands between the camera and the player. */
function fade<T extends Material>(m: T, sway = 0): T {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.time, uFocus: U.focus, uEye: U.eye })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #if defined(USE_INSTANCING) && ${sway > 0 ? 1 : 0}
          vec3 ip = instanceMatrix[3].xyz;
          float sw = sin(uTime * 1.7 + ip.x * .6 + ip.z * .8) * ${sway.toFixed(3)} * max(0., position.y);
          transformed.x += sw; transformed.z += sw * .5;
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wq = instanceMatrix * wq;
        #endif
        vW = (modelMatrix * wq).xyz;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec3 uFocus, uEye;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec3 ab = uFocus - uEye;
        float ft = dot(vW - uEye, ab) / dot(ab, ab);
        if (ft < .97) {
          float fd = length(vW - uEye - ab * ft);
          float keep = mix(.12, 1., smoothstep(1.3, 2.7, fd));
          float n = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
          if (n > keep) discard;
        }`)
  }
  m.customProgramCacheKey = () => `fade${sway}`
  return m
}

export const palette = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.55 })
export const gloss = new MeshStandardMaterial({ vertexColors: true, roughness: 0.16, envMapIntensity: 1 })
export const scenery = fade(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.5 }))
export const foliage = fade(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, envMapIntensity: 0.6 }), 0.05)
export const grass = fade(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.6 }), 0.35)
export const sceneryGloss = new MeshStandardMaterial({ vertexColors: true, roughness: 0.2, emissive: new Color('#1f8f78'), emissiveIntensity: 0.35 })

/** Lava and crystal: lit from inside. */
export const emberGloss = new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: new Color('#ff5a14'), emissiveIntensity: 0.55 })

const rim = (m: MeshStandardMaterial) => {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float rimF = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 2.4);
      outgoingLight += diffuseColor.rgb * rimF * 1.1 + vec3(.25, .5, .4) * rimF * .35;
      diffuseColor.a = mix(diffuseColor.a, 1., rimF);
      #include <opaque_fragment>`)
  }
  return m
}
export const jellyHigh = rim(new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, transparent: true, opacity: 0.86, envMapIntensity: 1 }))
/** Opaque fallback for low quality. */
export const jellyLow = rim(new MeshStandardMaterial({ vertexColors: true, roughness: 0.2, envMapIntensity: 1 }))

export const creatureMaterial = (name: string) => (name === 'gloss' ? gloss : palette)

const tinted = new Map<string, typeof palette>()
/** Same shared look, multiplied by an elder's colour. */
export const tintedMaterial = (name: string, tint: string) => {
  const k = name + tint
  if (!tinted.has(k)) { const m = creatureMaterial(name).clone(); m.color.set(tint); tinted.set(k, m) }
  return tinted.get(k)!
}

export function waterMaterial() {
  const P = MAP.pond
  return new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.time, uR: { value: new Vector2(P.rx, P.rz) }, uDeep: { value: P.deep }, uIsle: { value: P.islandR }, uFog: { value: new Color() }, uFogD: { value: new Vector2(40, 80) } },
    vertexShader: `varying vec2 vP; varying float vD; void main(){ vP = position.xy; vec4 v = modelViewMatrix * vec4(position,1.); vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float uTime, uDeep, uIsle; uniform vec2 uR, uFogD; uniform vec3 uFog; varying vec2 vP; varying float vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float e = length(vP / uR), isl = length(vP) - uIsle;
        float w = n(vP * 1.1 + uTime * .35) + n(vP * 2.3 - uTime * .4) * .5;
        float shore = min((1. - e) * 11., isl - .1);
        if (shore < 0.) discard;
        float deep = smoothstep(uDeep + .05, uDeep - .06, e) * smoothstep(.9, 2., isl);
        vec3 c = mix(vec3(.16,.62,.66), vec3(.02,.2,.42), deep);
        float cells = smoothstep(.70, .76, w) * (1. - smoothstep(.80, .86, w));
        c += cells * mix(.10, .16, deep);
        float foam = smoothstep(.75 + .25 * sin(uTime * 1.3 + w * 5.), .2, shore + (w - .7) * .6);
        c = mix(c, vec3(.82,.97,.95), foam * .8);
        // Dashed line where deep water starts, so the boundary is readable without colour.
        float line = smoothstep(.012, .004, abs(e - uDeep)) * step(.45, fract(atan(vP.y / uR.y, vP.x / uR.x) * 14. + uTime * .08));
        c = mix(c, vec3(.75,.95,1.), line * .55);
        float a = mix(.55, .9, deep) + foam * .3;
        gl_FragColor = vec4(mix(c, uFog, smoothstep(uFogD.x, uFogD.y, vD)), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

/** Swirling wind funnel. y in object space is lost after the rotation, so uv.y runs mouth (1) to far end (0). */
export function vortexMaterial() {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { uTime: U.time, uOn: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; vec3 q = position; float far = 1. - uv.y; q.y = q.y * mix(1., .5, far) + far * .95; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }',
    fragmentShader: `uniform float uTime, uOn; varying vec2 vU;
      void main(){
        float far = 1. - vU.y;
        float a = vU.x * 6.28318 + far * 5.5 + uTime * 11.;
        float band = smoothstep(.55, .95, sin(a * 3.)) + .6 * smoothstep(.8, 1., sin(a * 5. + 1.7));
        float ring = smoothstep(.8, 1., sin(far * 16. + uTime * 20.)) * .35;
        float fade = smoothstep(1., .45, far) * smoothstep(0., .08, far);
        gl_FragColor = vec4(mix(vec3(1.), vec3(.72, 1., .93), far), (band * .55 + ring + .07) * fade * uOn);
      }`,
  })
}

/** Upright whirlwind. Colour is set per tornado: plain, venomous or burning. */
export function tornadoMaterial() {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { uTime: U.time, uColor: { value: new Color('#ffffff') } },
    vertexShader: 'uniform float uTime; varying vec2 vU; void main(){ vU = uv; vec3 q = position; q.x += sin(uTime * 7. + uv.y * 5.) * .16 * uv.y; q.z += cos(uTime * 6. + uv.y * 4.) * .16 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }',
    fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vU;
      void main(){
        float a = vU.x * 6.28318 + vU.y * 7. - uTime * 14.;
        float band = smoothstep(.2, .9, sin(a * 2.)) * .75 + smoothstep(.6, 1., sin(a * 5. + 1.)) * .5;
        float fade = smoothstep(1., .7, vU.y) * smoothstep(0., .06, vU.y);
        gl_FragColor = vec4(mix(uColor, vec3(1.), band * .45), (band * .7 + .26) * fade);
      }`,
  })
}
