import {useCallback,useEffect,useMemo,useState} from "react";
import {ClipboardList,Package,RefreshCw,ShoppingCart} from "lucide-react";
import {supabase} from "../lib/supabase";

type CartRow={id:string;product_id:string;quantity:number|string};
type Product={id:string;seller_id:string;name:string;price:number|string|null;currency:string;unit_label:string;stock_qty:number|string|null;reserved_qty:number|string;minimum_order_qty:number|string;pricing_model:string;status:string};
type Seller={id:string;display_name:string;verification_status:string};
type Quote={id:string;seller_id:string;product_id:string|null;quantity:number|string|null;unit_label:string|null;message:string;status:string;seller_response:string|null;created_at:string};

const db=supabase as any;
const currencies:Record<string,string>={IRR:"ریال",USD:"دلار",EUR:"یورو",AED:"درهم",TRY:"لیر",AZN:"منات"};
type BuyerWorkspaceSnapshot={cart:CartRow[];products:Record<string,Product>;sellers:Record<string,Seller>;quotes:Quote[];savedAt:number};
const buyerWorkspaceCache=new Map<string,BuyerWorkspaceSnapshot>();
export function invalidateMarketplaceBuyerCache(userId:string){buyerWorkspaceCache.delete(userId);}

export default function MarketplaceBuyerWorkspace({userId}:{userId:string}){
 const initialSnapshot=buyerWorkspaceCache.get(userId);
 const initialSnapshotFresh=Boolean(initialSnapshot&&Date.now()-initialSnapshot.savedAt<45000);
 const[cart,setCart]=useState<CartRow[]>(()=>initialSnapshot?.cart||[]);
 const[products,setProducts]=useState<Record<string,Product>>(()=>initialSnapshot?.products||{});
 const[sellers,setSellers]=useState<Record<string,Seller>>(()=>initialSnapshot?.sellers||{});
 const[quotes,setQuotes]=useState<Quote[]>(()=>initialSnapshot?.quotes||[]);
 const[loading,setLoading]=useState(()=>!initialSnapshotFresh);
 const[busy,setBusy]=useState(false);
 const[error,setError]=useState("");
 const[notice,setNotice]=useState("");

 const load=useCallback(async(force=false)=>{
  if(!supabase||!userId){setError("نشست کاربر یا اتصال پایگاه داده در دسترس نیست.");setLoading(false);return;}
  const cached=buyerWorkspaceCache.get(userId);
  if(!force&&cached&&Date.now()-cached.savedAt<45000){setCart(cached.cart);setProducts(cached.products);setSellers(cached.sellers);setQuotes(cached.quotes);setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const cartResult=await db.from("marketplace_cart_items").select("id,product_id,quantity").eq("buyer_user_id",userId).order("created_at",{ascending:false});
   if(cartResult.error)throw cartResult.error;
   const nextCart=(cartResult.data||[]) as CartRow[];
   const productIds=[...new Set(nextCart.map(item=>item.product_id))];
   let nextProducts:Record<string,Product>={};
   let nextSellers:Record<string,Seller>={};
   if(productIds.length){
    const p=await db.from("marketplace_products").select("id,seller_id,name,price,currency,unit_label,stock_qty,reserved_qty,minimum_order_qty,pricing_model,status").in("id",productIds);
    if(p.error)throw p.error;
    nextProducts=Object.fromEntries(((p.data||[]) as Product[]).map(item=>[item.id,item]));
    const sellerIds=[...new Set(((p.data||[]) as Product[]).map(item=>item.seller_id))];
    if(sellerIds.length){
     const s=await db.from("marketplace_sellers").select("id,display_name,verification_status").in("id",sellerIds);
     if(s.error)throw s.error;
     nextSellers=Object.fromEntries(((s.data||[]) as Seller[]).map(item=>[item.id,item]));
    }
   }
   const q=await db.from("marketplace_quote_requests").select("id,seller_id,product_id,quantity,unit_label,message,status,seller_response,created_at").eq("buyer_user_id",userId).order("created_at",{ascending:false}).limit(30)
   if(q.error)throw q.error;
   const allSellerIds=[...new Set([...Object.values(nextProducts).map(item=>item.seller_id),...(q.data||[]).map((item:any)=>item.seller_id)])];
   if(allSellerIds.length){const sellerResult=await db.from("marketplace_sellers").select("id,display_name,verification_status").in("id",allSellerIds);if(sellerResult.error)throw sellerResult.error;nextSellers=Object.fromEntries(((sellerResult.data||[]) as Seller[]).map(item=>[item.id,item]));}
   const nextQuotes=(q.data||[]) as Quote[];
   buyerWorkspaceCache.set(userId,{cart:nextCart,products:nextProducts,sellers:nextSellers,quotes:nextQuotes,savedAt:Date.now()});
   setCart(nextCart);setProducts(nextProducts);setSellers(nextSellers);setQuotes(nextQuotes);
  }catch(e){setError(e instanceof Error?e.message:"دریافت سبد خرید انجام نشد.");}
  finally{setLoading(false);}
 },[userId]);

 useEffect(()=>{void load();},[load]);

 const groups=useMemo(()=>{
  const grouped:Record<string,CartRow[]>={};
  for(const item of cart){const sellerId=products[item.product_id]?.seller_id;if(!sellerId)continue;(grouped[sellerId]??=[]).push(item);}
  return grouped;
 },[cart,products]);
 const cartCount=cart.reduce((sum,item)=>sum+Number(item.quantity||0),0);
 const orphanItems=cart.filter(item=>!products[item.product_id]);

 async function changeQuantity(item:CartRow,delta:number){
  if(!supabase)return;
  const product=products[item.product_id];const next=Number(item.quantity)+delta;
  if(!product||next<=0)return;
  if(next<Number(product.minimum_order_qty)){setError("مقدار سبد نمی‌تواند از حداقل سفارش محصول کمتر باشد؛ برای حذف کامل از دکمه حذف استفاده کنید.");return;}
  if(product.stock_qty!==null&&next>Number(product.stock_qty)-Number(product.reserved_qty||0)){setError("مقدار درخواستی از موجودی قابل عرضه بیشتر است.");return;}
  setBusy(true);setError("");setNotice("");
  try{const {error}=await db.from("marketplace_cart_items").update({quantity:next}).eq("id",item.id);if(error)throw error;await load(true);}
  catch(e){setError(e instanceof Error?e.message:"تغییر تعداد انجام نشد.");}
  finally{setBusy(false);}
 }
 async function removeItem(item:CartRow){
  if(!supabase)return;
  setBusy(true);setError("");setNotice("");
  try{const {error}=await db.from("marketplace_cart_items").delete().eq("id",item.id);if(error)throw error;setNotice("محصول از سبد حذف شد.");await load(true);}
  catch(e){setError(e instanceof Error?e.message:"حذف محصول انجام نشد.");}
  finally{setBusy(false);}
 }

 return <section className="marketplace-buyer" dir="rtl">
  <div className="marketplace-buyer-heading"><div><span>خرید و پیگیری</span><h2><ShoppingCart size={21}/> سبد خرید</h2><p>در این مرحله فقط انتخاب محصول و نگهداری آن در سبد انجام می‌شود؛ ثبت سفارش و پرداخت در فاز بعدی فعال خواهد شد.</p></div><button type="button" onClick={()=>void load(true)} disabled={loading}><RefreshCw size={15}/> به‌روزرسانی</button></div>
  {error&&<div className="marketplace-error" role="alert">{error}</div>}{notice&&<div className="marketplace-buyer-notice">{notice}</div>}
  {loading?<div className="marketplace-empty"><Package size={30}/><strong>در حال دریافت اطلاعات خرید...</strong></div>:<>
   <div className="marketplace-buyer-stats"><span>تعداد اقلام سبد: <b>{cartCount.toLocaleString("fa-IR")}</b></span><span>درخواست‌های قیمت: <b>{quotes.length.toLocaleString("fa-IR")}</b></span></div>
   <h3>سبد خرید</h3>
   {orphanItems.length>0&&<div className="marketplace-cart-orphans">{orphanItems.map(item=><div key={item.id}><span>یکی از محصولات سبد دیگر برای خرید در دسترس نیست.</span><button type="button" disabled={busy} onClick={()=>void removeItem(item)}>حذف از سبد</button></div>)}</div>}
   {Object.keys(groups).length===0?<div className="marketplace-empty"><ShoppingCart size={30}/><strong>سبد خرید شما خالی است</strong><p>از بخش بازارگاه، محصولات دارای قیمت ثابت را به سبد اضافه کنید.</p></div>:Object.entries(groups).map(([sellerId,items])=>{
    const seller=sellers[sellerId];const total=items.reduce((sum,item)=>{const p=products[item.product_id];return sum+(p?.price===null?0:Number(p?.price||0)*Number(item.quantity));},0);const currency=products[items[0]?.product_id]?.currency||"";
    return <article className="marketplace-cart-seller" key={sellerId}>
     <header><strong>{seller?.display_name||"فروشنده"}</strong><small>{items.length.toLocaleString("fa-IR")} محصول</small></header>
     {items.map(item=>{const p=products[item.product_id];if(!p)return <div className="marketplace-cart-row" key={item.id}><span>این محصول دیگر در دسترس نیست.</span><button type="button" disabled={busy} onClick={()=>void removeItem(item)}>حذف</button></div>;return <div className="marketplace-cart-row" key={item.id}>
      <div><strong>{p.name}</strong><small>{Number(p.price||0).toLocaleString("fa-IR")} {currencies[p.currency]||p.currency} / {p.unit_label}</small></div>
      <div className="marketplace-cart-quantity"><button type="button" disabled={busy} onClick={()=>void changeQuantity(item,-1)}>−</button><b>{Number(item.quantity).toLocaleString("fa-IR")}</b><button type="button" disabled={busy} onClick={()=>void changeQuantity(item,1)}>+</button></div>
      <button type="button" className="marketplace-cart-remove" disabled={busy} onClick={()=>void removeItem(item)}>حذف</button>
     </div>;})}
     <div className="marketplace-cart-total"><span>جمع اقلام این فروشنده</span><strong>{total.toLocaleString("fa-IR")} {currencies[currency]||currency}</strong></div>
     <p className="marketplace-cart-phase-note">محصولات انتخاب‌شده در سبد شما نگهداری می‌شوند. ثبت سفارش و پرداخت پس از تکمیل مسیر مالی SARINA فعال خواهد شد.</p>
    </article>;
   })}
   <h3>درخواست‌های استعلام قیمت</h3>
   {quotes.length===0?<div className="marketplace-empty"><ClipboardList size={26}/><strong>هنوز درخواست قیمتی ثبت نشده است</strong></div>:<div className="marketplace-quote-list">{quotes.map(q=><article key={q.id}><div><strong>{sellers[q.seller_id]?.display_name||"فروشنده"}</strong><small>{new Date(q.created_at).toLocaleDateString("fa-IR")}</small></div><p>{q.message}</p><span>{q.status==="open"?"در انتظار پاسخ":q.status==="responded"?"پاسخ دریافت شد":q.status==="declined"?"ردشده":"بسته‌شده"}</span>{q.seller_response&&<blockquote>{q.seller_response}</blockquote>}</article>)}</div>}

  </>}
 </section>;
}
