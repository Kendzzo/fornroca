import {describe,it,expect} from 'vitest';
import {render} from '@testing-library/react';
import seed from '@/orders/catalog-seed.json';
import {hasCatalogArt,productArt} from '@/orders/catalog-art';
import {ProductArt} from '@/orders/ProductArt';
describe('Original product icons',()=>{
 it('covers all 90 catalog references, never relying on a generic fallback',()=>{expect(seed).toHaveLength(90);for(const p of seed)expect(hasCatalogArt(p.provider,p.name),p.name).toBe(true)});
 it('distinguishes flavors, formats and size variants',()=>{const p=(name:string)=>productArt('drinks',name);expect(p('Coca-Cola int. lata')).not.toEqual(p('Coca-Cola Zero lata'));expect(p('Fanta naranja lata')).not.toEqual(p('Fanta limón lata'));expect(p('Cacaolat 1 L')).not.toEqual(p('Cacaolat 200 ml'));expect(productArt('market','Alubias bote grande (12 unid.)')).not.toEqual(productArt('market','Alubias bote pequeño (24 unid.)'));});
 it('renders all 90 inline images with no external image URLs and hides duplicate semantics from AT',()=>{const {container}=render(<>{seed.map(p=><ProductArt key={p.provider+p.name} provider={p.provider} name={p.name}/>)}</>);expect(container.querySelectorAll('svg')).toHaveLength(90);expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(90);expect(container.querySelectorAll('img, image, use')).toHaveLength(0);expect(productArt('drinks','Referencia nueva')).toEqual({shape:'box',color:'#b8b2a5',label:'PRODUCTO',badge:''})});
});
