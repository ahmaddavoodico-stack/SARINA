import {ArrowRight,Leaf} from "lucide-react";
import MarketplaceShareCard from "./components/MarketplaceShareCard";
import SarinaSalesChat from "./components/SarinaSalesChat";

const PRODUCT_ID=/^[0-9a-f-]{36}$/i;

export default function PublicProductPage(){
 const path=window.location.pathname.split("/").filter(Boolean);
 const itemType=path[0]==="offer"?"farmer_offer":"catalog_product";
 const itemId=path[1]||"";
 if(!PRODUCT_ID.test(itemId))return <main dir="rtl" className="market-share-card"><h1>صفحه محصول پیدا نشد</h1><a href="/?marketplace=public">بازگشت به بازارگاه</a></main>;
 return <main className="public-product-page" dir="rtl">
  <header className="public-product-header"><a href="/?marketplace=public" aria-label="بازگشت به بازارگاه"><ArrowRight size={18}/> بازارگاه SARINA</a><span><Leaf size={17}/> هیچ کشاورزی تنها نیست</span></header>
  <MarketplaceShareCard itemType={itemType} itemId={itemId}/>
  <footer className="public-product-footer"><a href="/?marketplace=public">مشاهده سایر محصولات در SARINA</a><span>خرید مستقیم و آگاهانه از تولیدکنندگان</span></footer>
  <SarinaSalesChat/>
 </main>;
}
