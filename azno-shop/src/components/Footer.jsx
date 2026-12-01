import React from 'react';
import { FigmaAsset } from './FigmaAsset';
import { useLocale } from '../i18n';

const groups = [
  ['Learn more', [['What is Shop?', 'https://shop.com/what-is-shop'],['Why trust Shop?', 'https://shop.com/trust'],['Why use Shop Pay?', 'https://shop.com/buy-with-shop'],['Help center', 'https://help.shop.app/shop']]],
  ['Get started', [['For brands','https://www.shopify.com/shop'],['For creators','https://www.shopify.com/collabs/creators'],['For agents','https://shop.md/'],['Build your store','https://www.shopify.com/free-trial']]],
  ['Social', [['Instagram','https://instagram.com/shopapp']]],
  ['Legal', [['Terms of Service','https://shop.com/terms-of-service?locale=en-US'],['Privacy Policy','https://www.shopify.com/legal/privacy/app-users'],['Your Privacy Choices','https://privacy.shopify.com/']]],
];

export function Footer({ onCookies }) {
  const {t,locale,setLocale}=useLocale();
  return <footer className="site-footer"><div className="footer-inner">
    <div className="footer-top"><div className="footer-brand"><a href="https://shop.com/download" target="_blank" rel="noreferrer" className="download-qr" aria-label={t("Download Shop")}><FigmaAsset id="200543" /></a><FigmaAsset id="200545" /><p>{t("Shopping designed around you.")}</p></div>
      <div className="footer-links">{groups.map(([title, links]) => <nav key={title} aria-label={t(title)}><h2>{t(title)}</h2><ul>{links.map(([name,href]) => <li key={name}><a href={href} target="_blank" rel="noreferrer">{t(name)}{name==='Your Privacy Choices' && <img src="/assets/319895ce-cd39-4e67-996d-8768d9ea1ea7.svg" alt="" width="33" height="15.39" />}</a></li>)}{title==='Legal' && <li><button onClick={onCookies}>{t("Manage Cookies")}</button></li>}</ul></nav>)}</div>
    </div>
    <div className="app-badges"><a href="https://open.shop.app/E2jp6/yphyl/7qog" target="_blank" rel="noreferrer" aria-label={t("Download on the App Store")}><FigmaAsset id="200613" /></a><a href="https://open.shop.app/E2jp6/frmk/3n2h" target="_blank" rel="noreferrer" aria-label={t("Download on Google Play")}><FigmaAsset id="200644" /></a></div>
    <div className="footer-bottom"><span>{t("© Shopify Inc. 2026")}</span><button className="footer-language" onClick={()=>setLocale(locale==="fa"?"en":"fa")}>{t("Language")}: {locale==="fa"?"فارسی":"English"}</button><a className="powered-by" href="https://www.shopify.com/" target="_blank" rel="noreferrer"><span>{t("Powered by")}</span><img src="/assets/23515d77-cc13-4591-acbf-f4b14fa10774.svg" width="63" height="18" alt="Shopify" /></a></div>
  </div></footer>;
}
