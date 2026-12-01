import React, { useEffect, useMemo, useRef, useState } from 'react';
import data from './data.json';
import { ShopContent, ProductCard } from './components/ShopContent';
import { Footer } from './components/Footer';
import { FigmaAsset } from './components/FigmaAsset';
import { LanguageSwitcher, matchesProduct, useLocale } from './i18n';

const icons = {
  logo:'28dd6f9e-e0ab-4d46-b9f2-770fc543af8a.svg', home:'9c7505b9-9091-44cc-bf83-f9f8768600df.svg',
  explore:'de50f839-7e1b-4c48-b0b2-9a5fae452513.svg', cart:'8c254fa0-4b43-4317-82ba-cb0a31e78e30.svg',
  deals:'71571cde-38dd-4290-9699-76bcb6d2d633.svg', orders:'1cfa9b88-c0f0-44fd-a06e-16d1a3b215bf.svg',
  saved:'5966acb4-3655-4be4-9255-fec3773b74ce.svg', search:'3837d792-1c4d-46f2-a591-1af8a2698806.svg', attach:'de39c675-7ec8-44e6-95ac-ca7d75483e83.svg',
};
function Icon({ name, size=24 }) { return <img src={'/assets/'+icons[name]} alt="" width={size} height={size}/>; }
const defaultSuggestions=['Plant-based protein powders','Vegan leather handbags','Bedroom decor','Waterproof jackets','Hoodies'];
const allProducts=[...new Map([...data.products,...data.trending.flatMap(s=>s.products.map(p=>({...p,brand:s.name}))),...data.home.flatMap(s=>s.products.map(p=>({...p,brand:s.name}))),...data.spotlight.filter(p=>!p.collection)].map(p=>[p.image,p])).values()];
const storageKey='shop-preview-state-v1';
function readState() { try { const v=JSON.parse(localStorage.getItem(storageKey));return {cart:Array.isArray(v?.cart)?v.cart.filter(p=>typeof p.image==='string'&&typeof p.title==='string'):[],saved:Array.isArray(v?.saved)?v.saved.filter(p=>typeof p.image==='string'&&typeof p.title==='string'):[]}; } catch { return {cart:[],saved:[]}; } }

export default function App() {
  const {t,number,price,locale}=useLocale();
  const [state,setState]=useState(readState);
  const {cart,saved}=state;
  const [remember,setRemember]=useState(()=>localStorage.getItem('shop-preview-remember')!=='false');
  const [category,setCategory]=useState('Beauty');
  const [query,setQuery]=useState('');
  const [results,setResults]=useState(null);
  const [searchOpen,setSearchOpen]=useState(false);
  const [selectedSuggestion,setSelectedSuggestion]=useState(-1);
  const [panel,setPanel]=useState(null);
  const [notice,setNotice]=useState('');
  const [appPrompt,setAppPrompt]=useState(()=>sessionStorage.getItem('shop-app-prompt')!=='dismissed');
  const input=useRef(null), upload=useRef(null), dialog=useRef(null), returnFocus=useRef(null);
  const filtered=useMemo(()=>query.trim()?allProducts.filter(p=>matchesProduct(p,query)):[],[query]);
  const suggestions=query.trim() ? filtered.slice(0,5).map(p=>t(p.title)) : defaultSuggestions.map(text=>t(text));
  useEffect(()=>{try{if(remember)localStorage.setItem(storageKey,JSON.stringify(state));else localStorage.removeItem(storageKey);localStorage.setItem('shop-preview-remember',String(remember));}catch{}},[state,remember]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),2500);return()=>clearTimeout(t);},[notice]);
  useEffect(()=>{
    if(panel){returnFocus.current=document.activeElement;dialog.current.showModal();}
    else if(dialog.current.open){dialog.current.close();returnFocus.current?.focus();}
  },[panel?.type,panel?.image]);
  useEffect(()=>{document.body.classList.toggle('search-is-open',searchOpen);return()=>document.body.classList.remove('search-is-open');},[searchOpen]);
  function search(value=query){const term=value.trim();setQuery(term);setResults(term?allProducts.filter(p=>matchesProduct(p,term)):null);setSearchOpen(false);setSelectedSuggestion(-1);input.current?.blur();window.scrollTo({top:0,behavior:'instant'});}
  function scrollTo(id){setResults(null);setSearchOpen(false);requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}));}
  function save(product){const isSaved=saved.some(p=>p.image===product.image);setState(s=>({...s,saved:isSaved?s.saved.filter(p=>p.image!==product.image):[...s.saved,product]}));setNotice(isSaved?'Removed from saved items':'Added to saved items');}
  function addToCart(product){if(!product.price){setNotice('Choose an item with a listed price.');return;}setState(s=>{const old=s.cart.find(p=>p.image===product.image);return {...s,cart:old?s.cart.map(p=>p.image===product.image?{...p,quantity:(p.quantity||1)+1}:p):[...s.cart,{...product,quantity:1}]};});setNotice('Added to your cart');}
  const openProduct=product=>setPanel({...product,type:'product'});
  const openCollection=item=>setPanel({...data.discover.find(c=>c.title===item.title),...item,type:'collection'});
  const signIn=()=>setPanel({type:'account',title:'Sign in to Shop'});
  const navAction=name=>{
    if(name==='home') {setQuery('');scrollTo('featured');}
    if(name==='explore')scrollTo('categories');
    if(name==='deals')scrollTo('products');
    if(name==='cart')setPanel({type:'cart',title:'Your cart'});
    if(name==='orders')setPanel({type:'orders',title:'Your orders'});
    if(name==='saved')setPanel({type:'saved',title:'Saved items'});
  };
  return <>
    <LanguageSwitcher/>
    <a className="skip-link" href="#trending">{t("Skip to content")}</a>
    <aside className="site-navigation" aria-label={t("Shop navigation")}>
      <button className="desktop-logo" aria-label={t("Shop home")} onClick={()=>navAction('home')}><Icon name="logo" size={32}/></button>
      <nav className="main-navigation" aria-label={t("Main")}>{[['home','Home'],['explore','Explore'],['cart','View Cart'],['deals','Deals'],['orders','Orders']].map(([name,label])=><button key={name} className={`nav-${name} ${name==='home'&&results===null?'nav-selected':''}`} aria-label={t(label)} title={t(label)} onClick={()=>navAction(name)}><Icon name={name}/>{name==='cart'&&cart.length>0&&<span className="nav-badge">{number(cart.reduce((n,p)=>n+(p.quantity||1),0))}</span>}</button>)}<button className="mobile-sign-in" onClick={signIn}>{t("Sign in")}</button></nav>
      <nav className="account-navigation" aria-label={t("Account")}><button aria-label={t("View saved items")} title={t("Saved items")} onClick={()=>navAction('saved')}><Icon name="saved"/></button><button className="sign-in-button" onClick={signIn}>{t("Sign in")}</button></nav>
    </aside>
    <main id="main-content">
      <div className="mobile-wordmark"><FigmaAsset id="200545"/></div>
      {searchOpen && <button className="search-backdrop" aria-label={t("Close search")} onClick={()=>setSearchOpen(false)} tabIndex={-1}/>}
      <header className={`search-header ${searchOpen?'expanded':''}`}>
        <form className="search-form" role="search" onSubmit={e=>{e.preventDefault();search(selectedSuggestion>=0?suggestions[selectedSuggestion]:query);}}>
          <button type="submit" aria-label={t("Search")}><Icon name="search" size={20}/></button>
          <input ref={input} type="search" role="combobox" aria-autocomplete="list" aria-expanded={searchOpen} aria-controls="search-suggestions" aria-activedescendant={searchOpen&&selectedSuggestion>=0?`suggestion-${selectedSuggestion}`:undefined} aria-label={t("Search products and stores")} placeholder={t("What are you shopping for today?")} autoComplete="off" value={query} onFocus={()=>setSearchOpen(true)} onChange={e=>{setQuery(e.target.value);setSelectedSuggestion(-1);}} onKeyDown={e=>{if(e.key==='Escape'){setSearchOpen(false);input.current.blur();}else if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();setSearchOpen(true);setSelectedSuggestion(i=>(i+(e.key==='ArrowDown'?1:-1)+suggestions.length)%Math.max(suggestions.length,1));}}}/>
          {query && <button className="clear-search" type="button" aria-label={t("Clear search")} onClick={()=>{setQuery('');setResults(null);input.current.focus();}}>×</button>}
          <button type="button" aria-label={t("Attach image")} onClick={()=>upload.current.click()}><Icon name="attach"/></button>
          <input ref={upload} type="file" accept="image/*" hidden onChange={e=>{const file=e.target.files?.[0];if(file){if(file.size>10*1024*1024){setNotice('Choose an image smaller than 10 MB.');}else{setSearchOpen(false);setPanel({type:'image-search',title:'Search with an image',filename:file.name});}}e.target.value='';}}/>
        </form>
        {searchOpen && <div className="search-suggestions"><div className="suggestion-heading"><span>{t(query?'Products':'Suggested searches')}</span><button aria-label={t("Close search suggestions")} onClick={()=>{setSearchOpen(false);input.current.blur();}}>×</button></div><ul id="search-suggestions" role="listbox">{suggestions.map((text,i)=><li key={text} role="option" id={`suggestion-${i}`} aria-selected={selectedSuggestion===i}><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>search(text)}><Icon name="search" size={20}/><span>{text}</span></button></li>)}</ul>{query&&!suggestions.length&&<p className="no-suggestions">{t("No matching products. Try boots, beauty, or cookware.")}</p>}<a className="search-privacy" href="https://www.shopify.com/legal/privacy/consumers" target="_blank" rel="noreferrer">{t("Learn more about how we use your data to personalize your experience and ads. Recommendations are for informational purposes only.")}</a></div>}
      </header>
      {results===null ? <ShopContent saved={saved} onSave={save} onProduct={openProduct} onSignIn={signIn} onCollection={openCollection} category={category} setCategory={setCategory}/> : <section className="search-results"><button className="text-button" onClick={()=>{setResults(null);setQuery('');}}>{t("← Back to discovery")}</button><h1>{t("Results for “{query}”",{query})}</h1><p role="status">{t(results.length===1?'{count} product':'{count} products',{count:number(results.length)})}</p><div className="results-grid">{results.map(p=><ProductCard key={p.image} product={p} saved={saved} onSave={save} onProduct={openProduct}/>)}</div>{!results.length&&<div className="empty-state"><h2>{t("No products found")}</h2><p>{t("Try searching for boots, beauty, or cookware.")}</p></div>}</section>}
    </main>
    <Footer onCookies={()=>setPanel({type:'cookies',title:'Privacy preferences'})}/>
    {appPrompt&&<div className="app-download-prompt"><span className="app-prompt-icon"><FigmaAsset id="200545"/></span><div><strong>{t("Download Shop app")}</strong><p>{t("Over 8 million reviews in App Store and Google Play.")}</p></div><a href="https://shop.com/download" target="_blank" rel="noreferrer">{t("Get app")}</a><button aria-label={t("Dismiss app download prompt")} onClick={()=>{setAppPrompt(false);sessionStorage.setItem('shop-app-prompt','dismissed');}}>×</button></div>}
    <dialog ref={dialog} onCancel={()=>setPanel(null)} onClick={e=>{if(e.target===dialog.current)setPanel(null);}} aria-labelledby="panel-title">
      {panel&&<><button className="close-button" aria-label={t("Close dialog")} onClick={()=>setPanel(null)}>×</button><h2 id="panel-title">{t(panel.title)}</h2>
        {panel.type==='product'&&<><img className="product-image" src={panel.image} alt={t(panel.title)}/>{panel.brand&&<p className="product-brand">{panel.brand}</p>}<p className="product-price"><bdi dir="ltr">{panel.price?price(panel.price):panel.badge?price(panel.badge):t('Explore this product on Shop')}</bdi></p>{panel.price&&<button className="primary-button" onClick={()=>addToCart(panel)}>{t("Add to cart")}</button>}<button className="text-button" onClick={()=>save(panel)}>{t(saved.some(p=>p.image===panel.image)?'Saved ♥':'Save for later')}</button></>}
        {panel.type==='collection'&&<><img className="collection-image" src={panel.image} alt={t(panel.title)}/>{panel.description&&<p>{t(panel.description)}</p>}<div className="collection-products">{(panel.thumbnails||data.discover.find(c=>c.title===panel.title)?.thumbnails||[]).map(src=><img key={src} src={src} alt={t("Collection item")}/>)}</div></>}
        {['cart','saved'].includes(panel.type)&&<>{(panel.type==='cart'?cart:saved).length===0?<div className="empty-state"><Icon name={panel.type==='cart'?'cart':'saved'} size={24}/><p>{t(panel.type==='cart'?'Your cart is waiting for something you love.':'Save something you love to find it here.')}</p><button className="primary-button" onClick={()=>{setPanel(null);scrollTo('trending');}}>{t("Explore stores")}</button></div>:(panel.type==='cart'?cart:saved).map((p,i)=><div className="cart-item" key={p.image}><button className="cart-product" onClick={()=>openProduct(p)}><img src={p.image} alt=""/><span><strong>{t(p.title)}</strong><bdi dir="ltr">{price(p.price)}</bdi></span></button>{panel.type==='cart'&&<div className="quantity-control"><button aria-label={t("Decrease quantity of {title}",{title:t(p.title)})} onClick={()=>setState(s=>({...s,cart:s.cart.map((item,j)=>j===i?{...item,quantity:(item.quantity||1)-1}:item).filter(item=>item.quantity>0)}))}>−</button><span aria-label={t("Quantity")}>{number(p.quantity||1)}</span><button aria-label={t("Increase quantity of {title}",{title:t(p.title)})} onClick={()=>addToCart(p)}>+</button></div>}<button className="remove-item" aria-label={t("Remove {title}",{title:t(p.title)})} onClick={()=>setState(s=>({...s,[panel.type]:s[panel.type].filter((_,j)=>j!==i)}))}>{t("Remove")}</button></div>)}</>}
        {['account','orders'].includes(panel.type)&&<><p>{t(panel.type==='orders'?'Sign in on Shop to track your orders.':'Save your favorites and keep track of your orders.')}</p><a className="primary-button" href="https://shop.com/orders" target="_blank" rel="noreferrer">{t("Continue on Shop ↗")}</a></>}
        {panel.type==='cookies'&&<><p>{t("Choose whether to remember your cart and saved items on this device.")}</p><label className="preference-toggle"><span>{t("Remember my items")}</span><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/></label><button className="primary-button" onClick={()=>{setPanel(null);setNotice('Preferences saved');}}>{t("Save preferences")}</button></>}
        {panel.type==='image-search'&&<><p><bdi>{panel.filename}</bdi></p><p>{t("Image matching is available on Shop.")}</p><a className="primary-button" href="https://shop.com/" target="_blank" rel="noreferrer">{t("Search on Shop ↗")}</a></>}
      </>}
    </dialog>
    {notice&&<div className="toast" role="status">{t(notice)}</div>}
  </>;
}
