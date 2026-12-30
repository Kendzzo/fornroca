import {describe,it,expect} from 'vitest';
import {render,fireEvent} from '@testing-library/react';
import seed from '@/orders/catalog-seed.json';
import {hasCatalogArt,productArt} from '@/orders/catalog-art';
import {ProductArt,productPhoto} from '@/orders/ProductArt';
describe('Original product icons',()=>{
 it('covers all 90 catalog references, never relying on a generic fallback',()=>{expect(seed).toHaveLength(90);for(const p of seed)expect(hasCatalogArt(p.provider,p.name),p.name).toBe(true)});
 it('distinguishes flavors, formats and size variants',()=>{const p=(name:string)=>productArt('drinks',name);expect(p('Coca-Cola int. lata')).not.toEqual(p('Coca-Cola Zero lata'));expect(p('Fanta naranja lata')).not.toEqual(p('Fanta limón lata'));expect(p('Cacaolat 1 L')).not.toEqual(p('Cacaolat 200 ml'));expect(productArt('market','Alubias bote grande (12 unid.)')).not.toEqual(productArt('market','Alubias bote pequeño (24 unid.)'));});
 it('renders all 90 actual photo references with valid source URLs and keeps icon fallback',()=>{const {container}=render(<>{seed.map(p=><ProductArt key={p.provider+p.name} provider={p.provider} name={p.name}/>)}</>);expect(container.querySelectorAll('img')).toHaveLength(90);expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(90);for(const p of seed){const photo=productPhoto(p.provider,p.name);expect(photo?.url).toMatch(/^https:\/\//);expect(photo?.source).toMatch(/^https?:\/\//);}fireEvent.error(container.querySelector('img')!);expect(container.querySelectorAll('img')).toHaveLength(89);expect(container.querySelectorAll('svg')).toHaveLength(1);expect(productArt('drinks','Referencia nueva')).toEqual({shape:'box',color:'#b8b2a5',label:'PRODUCTO',badge:''})});
});
