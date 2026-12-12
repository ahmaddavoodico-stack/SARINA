import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function App() {
  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#" aria-label="SARINA">
          <span className="brand-mark">S</span>
          <span>SARINA</span>
        </a>
        <nav>
          <a href="#about">درباره سارینا</a>
          <a href="#how">چگونه همراهی می‌کنیم</a>
          <a href="#market">بازار</a>
        </nav>
        <a className="login" href="https://sarina-two.vercel.app">ورود به سارینا <span>↗</span></a>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><i /> همراهی هوشمند در مسیر کشاورزی</span>
          <h1>هیچ کشاورزی<br /><em>تنها نیست.</em></h1>
          <p className="lead">سارینا، همراه و هماهنگ‌کننده‌ای برای تصمیم‌های بهتر؛ پیوندی میان دانش انسانی، فناوری و فرصت‌های واقعی کشاورزی.</p>
          <div className="hero-actions">
            <a className="primary" href="#market">ورود به بازار سارینا <span>←</span></a>
            <a className="secondary" href="#about">با سارینا آشنا شوید</a>
          </div>
          <div className="trust-line"><span>انسان، پیش از فناوری</span><b>THE HUMAN FIRST</b></div>
        </div>
        <div className="hero-art" aria-label="تصویر انتزاعی مزرعه و رشد">
          <div className="sun" />
          <div className="field field-one" />
          <div className="field field-two" />
          <div className="field field-three" />
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="leaf leaf-one" /><div className="leaf leaf-two" /><div className="leaf leaf-three" />
          <div className="art-note"><span>01</span><div><b>انسان + فناوری</b><small>برای آینده‌ای پایدارتر</small></div></div>
        </div>
      </section>

      <section className="principles" id="about">
        <div><span className="number">01</span><h3>انسان‌محور</h3><p>فناوری باید در خدمت انسان باشد؛ نه برعکس.</p></div>
        <div><span className="number">02</span><h3>تصمیم آگاهانه</h3><p>دانش، داده و تجربه در کنار هم معنا پیدا می‌کنند.</p></div>
        <div><span className="number">03</span><h3>همراهی تا اجرا</h3><p>از شناخت مسئله تا پیگیری راه‌حل، کنار کشاورز.</p></div>
      </section>

      <section className="market" id="market">
        <div className="market-copy">
          <span className="eyebrow">فرصت‌های تازه برای محصولات کشاورزی</span>
          <h2>بازار سارینا؛<br /><em>از مزرعه تا فرصت</em></h2>
          <p>بازاری برای معرفی محصولات، ارتباط مستقیم خریداران و تولیدکنندگان و دیده‌شدن ظرفیت‌های واقعی مزارع.</p>
          <span className="coming">بخش بازار در حال آماده‌سازی است</span>
        </div>
        <div className="market-panel">
          <div className="market-icon">↗</div>
          <span className="panel-kicker">SARINA MARKET</span>
          <h3>محصول خوب،<br />فرصت بهتر.</h3>
          <p>زیرساخت بازار را با اطلاعات معتبر محصول و تأیید فروشنده توسعه می‌دهیم.</p>
          <div className="panel-foot"><span>بازار کشاورزی</span><span>۰۱ / ۰۱</span></div>
        </div>
      </section>

      <section className="closing" id="how">
        <span className="eyebrow">THE HUMAN FIRST</span>
        <h2>کشاورزی بهتر،<br /><em>با همراهی هم.</em></h2>
        <a className="primary" href="https://sarina-two.vercel.app">آشنایی با سامانه سارینا <span>↗</span></a>
      </section>

      <footer><a className="brand" href="#"><span className="brand-mark">S</span><span>SARINA</span></a><span>هیچ کشاورزی تنها نیست</span><small>© SARINA</small></footer>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
