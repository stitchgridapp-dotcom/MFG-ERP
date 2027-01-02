export default function Loading() {
  return (
    <main className="erp-page-loading" role="status" aria-label="Loading page">
      <style>{`
        .erp-page-loading{min-height:100vh;background:#f4f8f6;color:#152e2a;padding:0 24px 32px;overflow:hidden}
        .erp-skel{position:relative;overflow:hidden;background:#e5eeea;border-radius:10px}
        .erp-skel:after{content:"";position:absolute;inset:0;transform:translateX(-100%);background:linear-gradient(90deg,transparent,rgba(255,255,255,.78),transparent);animation:erpShimmer 1.35s infinite}
        @keyframes erpShimmer{100%{transform:translateX(100%)}}
        .erp-loading-top{height:76px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #e1eae5;margin:0 -24px 26px;padding:0 30px;background:#fff}
        .erp-loading-brand{display:flex;align-items:center;gap:12px}.erp-loading-logo{width:42px;height:42px;border-radius:12px}
        .erp-loading-shell{display:grid;grid-template-columns:220px minmax(0,1fr);gap:26px;max-width:1500px;margin:0 auto}
        .erp-loading-sidebar{padding:20px 16px;background:#07594f;border-radius:16px;min-height:calc(100vh - 130px)}
        .erp-loading-nav{height:38px;margin:18px 0;border-radius:9px;background:rgba(255,255,255,.13)}
        .erp-loading-main{min-width:0}.erp-loading-title{height:34px;width: min(340px,65%);margin:4px 0 12px}.erp-loading-subtitle{height:14px;width:220px;margin-bottom:26px}
        .erp-loading-actions{display:flex;justify-content:flex-end;margin-top:-54px;margin-bottom:26px}.erp-loading-button{width:150px;height:42px;border-radius:10px}
        .erp-loading-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:22px}
        .erp-loading-card{height:108px;padding:18px;border:1px solid #e2ebe6;background:#fff;border-radius:14px}
        .erp-loading-line{height:12px;margin:10px 0}.erp-loading-line.short{width:42%}.erp-loading-line.medium{width:68%}.erp-loading-panels{display:grid;grid-template-columns:1.3fr 1fr;gap:16px}
        .erp-loading-panel{min-height:260px;background:#fff;border:1px solid #e2ebe6;border-radius:14px;padding:18px}
        .erp-loading-row{height:42px;margin:14px 0;border-radius:8px}
        @media(max-width:760px){.erp-page-loading{padding:0 14px 24px}.erp-loading-top{height:64px;margin:0 -14px 18px;padding:0 16px}.erp-loading-shell{display:block}.erp-loading-sidebar{display:none}.erp-loading-title{height:28px;width:76%;margin-top:8px}.erp-loading-subtitle{width:65%;margin-bottom:20px}.erp-loading-actions{margin:0 0 18px}.erp-loading-button{width:100%;height:46px}.erp-loading-cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.erp-loading-card{height:92px;padding:12px}.erp-loading-panels{grid-template-columns:1fr;gap:12px}.erp-loading-panel{min-height:180px;padding:14px}}
        @media(prefers-reduced-motion:reduce){.erp-skel:after{animation:none}}
      `}</style>
      <header className="erp-loading-top">
        <div className="erp-loading-brand"><div className="erp-skel erp-loading-logo"/><div className="erp-skel" style={{width:112,height:20}}/></div>
        <div className="erp-skel" style={{width:42,height:42,borderRadius:14}}/>
      </header>
      <div className="erp-loading-shell">
        <aside className="erp-loading-sidebar" aria-hidden="true">
          <div className="erp-skel" style={{height:16,width:"65%",background:"rgba(255,255,255,.2)"}}/>
          {Array.from({length:7},(_,i)=><div key={i} className="erp-loading-nav"/>)}
        </aside>
        <section className="erp-loading-main" aria-hidden="true">
          <div className="erp-skel erp-loading-title"/>
          <div className="erp-skel erp-loading-subtitle"/>
          <div className="erp-loading-actions"><div className="erp-skel erp-loading-button"/></div>
          <div className="erp-loading-cards">{Array.from({length:4},(_,i)=><div className="erp-loading-card" key={i}><div className="erp-skel erp-loading-line short"/><div className="erp-skel erp-loading-line medium"/><div className="erp-skel erp-loading-line short"/></div>)}</div>
          <div className="erp-loading-panels"><div className="erp-loading-panel"><div className="erp-skel erp-loading-line medium"/>{Array.from({length:4},(_,i)=><div className="erp-skel erp-loading-row" key={i}/>)}</div><div className="erp-loading-panel"><div className="erp-skel erp-loading-line medium"/>{Array.from({length:3},(_,i)=><div className="erp-skel erp-loading-row" key={i}/>)}</div></div>
        </section>
      </div>
    </main>
  );
}
