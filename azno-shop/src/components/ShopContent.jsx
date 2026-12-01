import React, { useEffect, useMemo, useRef, useState } from 'react';
import data from '../data.json';
import { Carousel } from './Carousel';
import { Hero } from './Hero';
import { useLocale } from '../i18n';

const arrow = '/assets/0e6cc542-9284-40ae-bb9a-534a7dc17014.svg';
const titleOf = image => image.title || 'Product';
export function SaveButton({ product, saved, onSave }) {
  const {t}=useLocale();
  const selected = saved.some(item => item.image === product.image);
  return <button className={`save-button ${selected ? 'is-saved' : ''}`} aria-label={t(selected?'Remove from saved items: {title}':'Add to saved items: {title}',{title:t(titleOf(product))})} aria-pressed={selected} onClick={() => onSave(product)}><img src="/assets/5966acb4-3655-4be4-9255-fec3773b74ce.svg" width="24" height="24" alt="" /></button>;
}
function Heading({ children, onClick }) {
  const {t}=useLocale();
  return <div className="section-heading">{onClick ? <button onClick={onClick}><h2>{t(children)}</h2><span className="heading-arrow"><img src={arrow} width="20" height="20" alt="" /></span></button> : <h2>{t(children)}</h2>}</div>;
}
export function StoreCard({ store, saved, onSave, onProduct }) {
  const {t,number,price}=useLocale();
  const p = store.products;
  return <article className="store-card" style={{ '--store-color':store.color }}>
    <img className="store-background" src={store.image} alt="" loading="lazy" />
    <div className="store-shade" />
    <a href={store.href} target="_blank" rel="noreferrer" className={`store-identity ${store.avatar ? 'avatar-identity' : ''}`} aria-label={`${store.name} ${number(store.rating)} ${number(store.reviews)}`}>
      {store.avatar ? <><img className="store-avatar" src={store.logo} alt="" /><div><h3>{store.name}</h3><div className="store-rating">{number(store.rating)}<img src="/assets/22bb4429-9ed7-4311-af05-a7ce70c5f042.svg" width="12" height="12" alt=""/>{number(store.reviews)}</div></div></> : <><img className={`store-logo ${store.logo.endsWith('.svg')?'vector-logo':''}`} src={store.logo} alt={store.name} width={store.logo.endsWith('.svg')?store.logoWidth:undefined} height={store.logo.endsWith('.svg')?store.logoHeight:undefined} /><div className="store-rating">{number(store.rating)}<img src="/assets/22bb4429-9ed7-4311-af05-a7ce70c5f042.svg" width="12" height="12" alt="" />{number(store.reviews)}</div></>}
    </a>
    <div className="store-products">{p.map(product => <div className="mini-product" key={product.image}>
      <button aria-label={t("View {title} details",{title:t(product.title)})+(product.price?", "+price(product.price):"")} onClick={() => onProduct(product)}><img className="mini-product-image" src={product.image} alt={t(product.title)} loading="lazy" />{product.price && <span className="price-pill"><bdi dir="ltr">{price(product.price)}</bdi></span>}</button>
      <SaveButton product={product} saved={saved} onSave={onSave} />
    </div>)}</div>
  </article>;
}
export function ProductCard({ product, saved, onSave, onProduct }) {
  const {t,number,price}=useLocale();
  return <article className="product-card"><div className="product-card-image"><button onClick={() => onProduct(product)} aria-label={t("View {title} details",{title:t(product.title)})}><img src={product.image} alt={t(product.title)} loading="lazy" /></button><SaveButton product={product} saved={saved} onSave={onSave} /></div><button className="product-info" onClick={() => onProduct(product)}><span>{product.brand}</span><h3>{t(product.title)}</h3>{product.reviews && <span className="product-rating"><span aria-label={t("5 out of 5 stars")}>{Array.from({length:5},(_,i)=><img key={i} src="/assets/b007409d-d992-43ee-8789-f75a68e3d58c.svg" alt="" width="12" height="12"/>)}</span> {number(product.reviews)}</span>}<span><bdi dir="ltr">{price(product.price)}</bdi>{product.originalPrice && <s><bdi dir="ltr">{price(product.originalPrice)}</bdi></s>}</span></button></article>;
}

const tabNames = ['Baby & toddler','Sporting goods','Food & drinks','Toys & games','Pet supplies','Beauty','Women','Men','Home','Fitness & nutrition'];
export function ShopContent({ saved, onSave, onProduct, onSignIn, onCollection, category, setCategory }) {
  const {t,rtl,locale}=useLocale();
  const tabList=useRef(null);
  useEffect(() => {
    const el=tabList.current;
    const selected=el?.querySelector('[aria-selected="true"]');
    const center=()=>{if(selected){const parentRect=el.getBoundingClientRect(),rect=selected.getBoundingClientRect();el.scrollLeft+=(rect.left+rect.width/2)-(parentRect.left+parentRect.width/2);}};
    center();
    let active=true;
    document.fonts.ready.then(()=>{if(active)center();});
    const observer=new ResizeObserver(center);
    if(selected)observer.observe(selected);
    if(el)observer.observe(el);
    return()=>{active=false;observer.disconnect();};
  },[category,locale]);
  const products=useMemo(()=>{
    if(category==='Beauty')return data.products;
    if(category==='Home')return data.home.flatMap(s=>s.products.map(p=>({...p,brand:s.name})));
    if(category==='Women')return data.spotlight.slice(1,6).filter(p=>!p.collection);
    if(category==='Men')return data.spotlight.slice(7).filter(p=>!p.collection);
    const indices={'Pet supplies':[3],'Baby & toddler':[2],'Fitness & nutrition':[5,8]};
    return (indices[category]||[]).flatMap(i=>data.trending[i].products.map(p=>({...p,brand:data.trending[i].name})));
  },[category]);
  function choose(name) { setCategory(name==='Gifts'?'Beauty':name); requestAnimationFrame(()=>document.getElementById('products')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})); }
  return <div className="shop-content">
    <nav className="category-nav" aria-label={t("Shopping categories")}>{data.topNav.map(item => <button key={item.name} onClick={()=>item.name==='Holiday Sale'?document.getElementById('products')?.scrollIntoView({behavior:'smooth'}):choose(item.name)}><span className="category-orb"><img src={item.image} alt="" /></span><span>{t(item.name)}</span></button>)}<button aria-label={t("Explore all categories")} onClick={()=>document.getElementById('categories')?.scrollIntoView({behavior:'smooth'})}><img src="/assets/abe2d3a9-8cf1-4cf3-8ec5-56ec26b62acf.svg" alt="" width="24" height="24"/></button></nav>
    <Hero onSignIn={onSignIn}/>
    <section id="trending" className="shop-section"><Heading>Trending stores</Heading><Carousel label="trending stores" className="store-carousel">{data.trending.map(store=><StoreCard key={store.id} store={store} saved={saved} onSave={onSave} onProduct={onProduct}/>)}</Carousel></section>
    <section id="categories" className="shop-section"><Heading onClick={()=>document.getElementById('categories')?.scrollIntoView({behavior:'smooth'})}>Categories</Heading><div className="category-grid">{data.categories.map(item=><button className="category-card" key={item.name} onClick={()=>choose(item.name)}><img src={item.image} alt="" loading="lazy"/><span>{t(item.name)}</span></button>)}</div></section>
    <section id="products" className="shop-section products-section" aria-label={t("Trending products")}>
      <div className="product-tabs" role="tablist" aria-label={t("Trending product categories")} ref={tabList}>{tabNames.map((name,i)=><button key={name} id={`category-tab-${i}`} role="tab" aria-selected={category===name} aria-controls="category-products" tabIndex={category===name?0:-1} onClick={()=>setCategory(name)} onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabNames.length-1:(i+(e.key==='ArrowRight'?(rtl?-1:1):(rtl?1:-1))+tabNames.length)%tabNames.length;setCategory(tabNames[next]);requestAnimationFrame(()=>document.getElementById(`category-tab-${next}`)?.focus({preventScroll:true}));}}}>{category===name && <img className="tab-object" src={category==='Beauty'?'/assets/7faa420f-989d-42eb-9122-09869eb31ef8.png':data.categories.find(c=>c.name===name)?.image} alt=""/>}<span>{t(name)}</span></button>)}</div>
      <div role="tabpanel" id="category-products" aria-labelledby={`category-tab-${tabNames.indexOf(category)}`} tabIndex={0}>{products.length ? <Carousel key={category} label={t("{category} products",{category:t(category)})} className="product-carousel">{products.map(product=><ProductCard key={product.id||product.image} product={product} saved={saved} onSave={onSave} onProduct={onProduct}/>)}</Carousel>:<div className="empty-category"><p>{t("Explore the latest {category} on Shop.",{category:t(category)})}</p><a href={`https://shop.com/search?q=${encodeURIComponent(category)}`} target="_blank" rel="noreferrer">{t("Browse on Shop ↗")}</a></div>}</div>
    </section>
    <section id="home" className="shop-section"><Heading onClick={()=>choose('Home')}>Home</Heading><Carousel label="home stores" className="home-carousel">{data.home.map(store=><StoreCard key={store.id} store={store} saved={saved} onSave={onSave} onProduct={onProduct}/>)}</Carousel></section>
    <section id="spotlight" className="shop-section"><Heading>In the spotlight</Heading><div className="spotlight-grid">{[0,1].map(group=><React.Fragment key={group}><div className="spotlight-column"><button className="spotlight-story" onClick={()=>onCollection(data.spotlight[group*6])}><img src={data.spotlight[group*6].image} alt="" loading="lazy"/><span className="story-arrow">{rtl?"←":"→"}</span><h3>{t(data.spotlight[group*6].title)}</h3></button><div className="spotlight-pair">{data.spotlight.slice(group*6+1,group*6+3).map(p=><SpotlightProduct key={p.id} product={p} onProduct={onProduct}/>)}</div></div><div className="spotlight-column"><div className="spotlight-pair">{data.spotlight.slice(group*6+3,group*6+5).map(p=><SpotlightProduct key={p.id} product={p} onProduct={onProduct}/>)}</div><SpotlightProduct product={data.spotlight[group*6+5]} onProduct={onProduct} large/></div></React.Fragment>)}</div></section>
    <section id="discover" className="discover-section"><h2>{t("Discover something")}<br/>{t("you")} <img src="/assets/b13761b1-12c8-47b9-b9ed-4ffeb74e9064.png" alt=""/> {t("love")}</h2><Carousel label="curated collections" className="discover-carousel" initialIndex={1}>{data.discover.map(item=><button className="discover-card" key={item.id} onClick={()=>onCollection(item)}><img className="discover-background" src={item.image} alt="" loading="lazy"/><div className="discover-caption"><div><h3>{t(item.title)}</h3><p>{t(item.description)}</p></div><div className="collection-thumbnails">{item.thumbnails.map(src=><img key={src} src={src} alt="" loading="lazy"/>)}</div></div></button>)}</Carousel></section>
  </div>;
}

function SpotlightProduct({ product, onProduct, large }) {
  const {t,price}=useLocale();
  return <button className={`spotlight-product ${large?'spotlight-large':''}`} onClick={()=>onProduct(product)} aria-label={t("View {title} details",{title:t(product.title)})}><img src={product.image} alt={t(product.title)} loading="lazy"/>{product.badge && <span className={`price-pill ${product.badge.includes('off')?'sale-pill':''}`}>{price(product.badge)}</span>}</button>;
}
