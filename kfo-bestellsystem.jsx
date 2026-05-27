import { useState, useEffect, useRef, useCallback } from "react";

const KEYS = { articles:"kfo_v3_articles", orders:"kfo_v3_orders", suppliers:"kfo_v3_suppliers", staff:"kfo_v3_staff" };

const defaultSuppliers = [
  { id:"s1", name:"Dentaurum",      color:"#0057a8" },
  { id:"s2", name:"Forestadent",    color:"#c0392b" },
  { id:"s3", name:"3M Unitek",      color:"#e67e22" },
  { id:"s4", name:"TP Orthodontics",color:"#27ae60" },
  { id:"s5", name:"Sonstiger",      color:"#7f8c8d" },
];

const defaultArticles = [
  { id:"a1", name:"Brackets MBT 022",      supplierId:"s1", category:"Brackets",  unit:"Pkg",   stock:8,  safetyStock:2, reorderPoint:5,  reorderQty:10, price:"" },
  { id:"a2", name:"Nickel-Titan Bogen 016", supplierId:"s1", category:"Bögen",     unit:"Pkg",   stock:6,  safetyStock:2, reorderPoint:6,  reorderQty:12, price:"" },
  { id:"a3", name:"Ligaturdrähte 0.010",    supplierId:"s2", category:"Ligaturen", unit:"Rolle", stock:4,  safetyStock:1, reorderPoint:3,  reorderQty:6,  price:"" },
  { id:"a4", name:"Separierelastike",       supplierId:"s3", category:"Elastiken", unit:"Pkg",   stock:1,  safetyStock:2, reorderPoint:4,  reorderQty:8,  price:"" },
  { id:"a5", name:"Handschuhe M",           supplierId:"s5", category:"Hygiene",   unit:"Box",   stock:5,  safetyStock:1, reorderPoint:3,  reorderQty:5,  price:"" },
];

const defaultStaff = ["Dr. Müller","MFA Sandra","MFA Julia","Verwaltung"];

function uid() { return Math.random().toString(36).slice(2,9); }
function today() { return new Date().toLocaleDateString("de-DE"); }
function stockStatus(a) {
  if (a.stock <= a.safetyStock)  return "critical";
  if (a.stock <= a.reorderPoint) return "reorder";
  return "ok";
}

// ─── QR-Code via Google Charts API ───────────────────────────────────────────
function qrUrl(articleId) {
  const data = encodeURIComponent(`kfo-scan:${articleId}`);
  return `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${data}`;
}

// ─── QR Scanner Component (uses jsQR via CDN) ────────────────────────────────
function QRScanner({ onScan, onClose }) {
  const videoRef  = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef    = useRef(null);
  const [status, setStatus] = useState("Kamera wird gestartet…");
  const [error,  setError]  = useState(null);

  const tick = useCallback(() => {
    const video  = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
      rafRef.current = requestAnimationFrame(tick);
      return;
    }
    canvas.height = video.videoHeight;
    canvas.width  = video.videoWidth;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    if (window.jsQR) {
      const code = window.jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts:"dontInvert" });
      if (code) { onScan(code.data); return; }
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [onScan]);

  useEffect(() => {
    // Load jsQR dynamically
    if (!window.jsQR) {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js";
      s.onload = () => setStatus("Bereit – QR-Code ins Bild halten");
      document.head.appendChild(s);
    } else {
      setStatus("Bereit – QR-Code ins Bild halten");
    }

    navigator.mediaDevices?.getUserMedia({ video: { facingMode:"environment" } })
      .then(stream => {
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
        rafRef.current = requestAnimationFrame(tick);
      })
      .catch(() => setError("Kamera-Zugriff verweigert. Bitte in den Browser-Einstellungen erlauben."));

    return () => {
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, [tick]);

  return (
    <div style={S.overlay}>
      <div style={{...S.modal, maxWidth:400, textAlign:"center"}}>
        <h3 style={S.modalTitle}>📷 QR-Code scannen</h3>
        {error
          ? <div style={{color:"#e74c3c",padding:16,background:"#fde8e8",borderRadius:10,marginBottom:16}}>{error}</div>
          : <>
              <div style={{position:"relative",borderRadius:12,overflow:"hidden",background:"#000",marginBottom:12}}>
                <video ref={videoRef} style={{width:"100%",display:"block"}} playsInline muted/>
                {/* Scan-Rahmen */}
                <div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",pointerEvents:"none"}}>
                  <div style={{width:180,height:180,border:"3px solid #4fc3f7",borderRadius:16,boxShadow:"0 0 0 4000px rgba(0,0,0,.4)"}}/>
                </div>
              </div>
              <canvas ref={canvasRef} style={{display:"none"}}/>
              <div style={{color:"#7a92a9",fontSize:13,marginBottom:16}}>{status}</div>
            </>
        }
        <button style={S.btnGhost} onClick={onClose}>Abbrechen</button>
      </div>
    </div>
  );
}

// ─── QR Labels Modal ──────────────────────────────────────────────────────────
function QRLabelsModal({ articles, suppliers, onClose }) {
  const sup = id => suppliers.find(s=>s.id===id)||{name:"?"};
  return (
    <div style={S.overlay}>
      <div style={{...S.modal, maxWidth:720}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <h3 style={S.modalTitle}>🖨️ QR-Code Aufkleber drucken</h3>
          <button style={S.btnPrimary} onClick={()=>window.print()}>🖨️ Drucken</button>
        </div>
        <p style={{color:"#7a92a9",fontSize:13,marginBottom:16}}>
          Diese Seite drucken → Aufkleber ausschneiden → am jeweiligen Regal/Schrank befestigen.
          Beim Scannen mit der App wird der Bestand automatisch um 1 reduziert.
        </p>
        <style>{`@media print { .no-print { display:none!important; } .print-grid { display:grid!important; } }`}</style>
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12}} className="print-grid">
          {articles.map(a => (
            <div key={a.id} style={{border:"2px dashed #d0dae8",borderRadius:10,padding:12,textAlign:"center",background:"white"}}>
              <img src={qrUrl(a.id)} alt={a.name} style={{width:100,height:100}}/>
              <div style={{fontWeight:700,fontSize:12,marginTop:6,color:"#1a2942"}}>{a.name}</div>
              <div style={{fontSize:11,color:"#7a92a9"}}>{sup(a.supplierId).name} · {a.unit}</div>
              <div style={{fontSize:10,color:"#aab8c8",marginTop:2}}>ID: {a.id}</div>
            </div>
          ))}
        </div>
        <div style={{marginTop:16,textAlign:"right"}} className="no-print">
          <button style={S.btnGhost} onClick={onClose}>Schließen</button>
        </div>
      </div>
    </div>
  );
}

// ─── Scan Result Modal ────────────────────────────────────────────────────────
function ScanResultModal({ article, supplier, onConfirm, onCancel, qty, setQty }) {
  const status = stockStatus(article);
  const newStock = Math.max(0, article.stock - qty);
  const newStatus = stockStatus({...article, stock: newStock});
  return (
    <div style={S.overlay}>
      <div style={{...S.modal, maxWidth:400}}>
        <div style={{textAlign:"center",marginBottom:16}}>
          <div style={{fontSize:48,marginBottom:8}}>✅</div>
          <h3 style={{...S.modalTitle,textAlign:"center"}}>Artikel erkannt</h3>
        </div>

        <div style={{background:"#f7f9fc",borderRadius:10,padding:14,marginBottom:16}}>
          <div style={{fontWeight:700,fontSize:16,color:"#1a2942"}}>{article.name}</div>
          <div style={{fontSize:13,color:"#7a92a9",marginTop:2}}>
            <span style={{...S.supTag, background:supplier.color+"22", color:supplier.color, border:`1px solid ${supplier.color}44`}}>{supplier.name}</span>
            &nbsp;· {article.unit}
          </div>
          <div style={{display:"flex",gap:16,marginTop:12,justifyContent:"center"}}>
            <div style={{textAlign:"center"}}>
              <div style={{fontSize:11,color:"#7a92a9"}}>Aktuell</div>
              <div style={{fontSize:22,fontWeight:700,color: status==="critical"?"#e74c3c":status==="reorder"?"#d68910":"#27ae60"}}>{article.stock}</div>
            </div>
            <div style={{textAlign:"center",fontSize:24,color:"#aab8c8",alignSelf:"center"}}>→</div>
            <div style={{textAlign:"center"}}>
              <div style={{fontSize:11,color:"#7a92a9"}}>Nach Abbuchung</div>
              <div style={{fontSize:22,fontWeight:700,color: newStatus==="critical"?"#e74c3c":newStatus==="reorder"?"#d68910":"#27ae60"}}>{newStock}</div>
            </div>
          </div>
        </div>

        {newStatus==="critical" && (
          <div style={{background:"#fde8e8",border:"1px solid #f5b7b1",borderRadius:8,padding:12,marginBottom:12,fontSize:13,color:"#c0392b",fontWeight:600}}>
            ⚠️ Achtung: Sicherheitsbestand wird unterschritten! Sofort bestellen.
          </div>
        )}
        {newStatus==="reorder" && newStatus!==status && (
          <div style={{background:"#fef3e2",border:"1px solid #f9ca8b",borderRadius:8,padding:12,marginBottom:12,fontSize:13,color:"#d68910",fontWeight:600}}>
            🔔 Meldebestand erreicht – bitte nachbestellen.
          </div>
        )}

        <div style={{marginBottom:16}}>
          <label style={S.label}>Anzahl abbuchen:</label>
          <input type="number" min="1" max={article.stock} style={{...S.input,textAlign:"center",fontSize:18,fontWeight:700}}
            value={qty} onChange={e=>setQty(Math.max(1,parseInt(e.target.value)||1))}/>
        </div>

        <div style={S.modalFooter}>
          <button style={S.btnGhost} onClick={onCancel}>Abbrechen</button>
          <button style={S.btnPrimary} onClick={onConfirm}>✓ {qty}× abbuchen</button>
        </div>
      </div>
    </div>
  );
}

// ─── Haupt-App ────────────────────────────────────────────────────────────────
export default function KFOBestellSystem() {
  const [articles,     setArticles]     = useState(defaultArticles);
  const [orderHistory, setOrderHistory] = useState([]);
  const [suppliers,    setSuppliers]    = useState(defaultSuppliers);
  const [staff,        setStaff]        = useState(defaultStaff);
  const [tab,          setTab]          = useState("lager");
  const [cart,         setCart]         = useState([]);
  const [notification, setNotification] = useState(null);

  // Modal states
  const [showAddArticle,  setShowAddArticle]  = useState(false);
  const [editArticle,     setEditArticle]     = useState(null);
  const [showOrderModal,  setShowOrderModal]  = useState(false);
  const [showScanner,     setShowScanner]     = useState(false);
  const [showQRLabels,    setShowQRLabels]    = useState(false);
  const [scanResult,      setScanResult]      = useState(null); // {article, supplier}
  const [scanQty,         setScanQty]         = useState(1);

  // Load from storage
  useEffect(() => {
    (async () => {
      try {
        const a  = await window.storage.get(KEYS.articles);  if (a)  setArticles(JSON.parse(a.value));
        const o  = await window.storage.get(KEYS.orders);    if (o)  setOrderHistory(JSON.parse(o.value));
        const s  = await window.storage.get(KEYS.suppliers); if (s)  setSuppliers(JSON.parse(s.value));
        const st = await window.storage.get(KEYS.staff);     if (st) setStaff(JSON.parse(st.value));
      } catch(e) {}
    })();
  }, []);

  const saveArticles  = async d => { setArticles(d);     await window.storage.set(KEYS.articles,  JSON.stringify(d)); };
  const saveOrders    = async d => { setOrderHistory(d); await window.storage.set(KEYS.orders,    JSON.stringify(d)); };
  const saveSuppliers = async d => { setSuppliers(d);    await window.storage.set(KEYS.suppliers, JSON.stringify(d)); };
  const saveStaff     = async d => { setStaff(d);        await window.storage.set(KEYS.staff,     JSON.stringify(d)); };

  const notify = (msg, type="success") => {
    setNotification({msg,type});
    setTimeout(()=>setNotification(null), 3500);
  };

  // ── QR-Scan Handler ──
  const handleScan = useCallback((data) => {
    if (!data.startsWith("kfo-scan:")) return;
    const articleId = data.replace("kfo-scan:","");
    const article   = articles.find(a => a.id===articleId);
    if (!article) { notify("Artikel nicht gefunden!", "error"); setShowScanner(false); return; }
    const supplier  = suppliers.find(s => s.id===article.supplierId) || {name:"?",color:"#999"};
    setShowScanner(false);
    setScanQty(1);
    setScanResult({article, supplier});
  }, [articles, suppliers]);

  const confirmScan = async () => {
    if (!scanResult) return;
    const { article } = scanResult;
    const newStock = Math.max(0, article.stock - scanQty);
    const updated  = articles.map(a => a.id===article.id ? {...a, stock:newStock} : a);
    await saveArticles(updated);
    const updatedArticle = {...article, stock:newStock};
    const status = stockStatus(updatedArticle);

    // Auto-add to cart if reorder/critical
    if (status==="critical" || status==="reorder") {
      const sup = suppliers.find(s=>s.id===article.supplierId)||{name:"?"};
      setCart(prev => {
        const ex = prev.find(c=>c.articleId===article.id);
        if (ex) return prev;
        return [...prev, {articleId:article.id, qty:article.reorderQty, note:"Auto via Scan", staffName:"Scanner"}];
      });
      notify(`${scanQty}× abgebucht · ${status==="critical"?"🔴 KRITISCH – zur Bestellliste hinzugefügt!":"🔔 Meldebestand – zur Bestellliste hinzugefügt!"}`, status==="critical"?"error":"warn");
    } else {
      notify(`✓ ${scanQty}× „${article.name}" abgebucht · Bestand: ${newStock} ${article.unit}`);
    }
    setScanResult(null);
  };

  // ── Cart ──
  const addToCart = (article, qty=1, note="", staffName="") => {
    setCart(prev => {
      const ex = prev.find(c=>c.articleId===article.id);
      if (ex) return prev.map(c=>c.articleId===article.id?{...c,qty:c.qty+qty}:c);
      return [...prev, {articleId:article.id, qty, note, staffName}];
    });
    notify(`„${article.name}" zur Bestellliste hinzugefügt`);
  };
  const removeFromCart = id => setCart(prev=>prev.filter(c=>c.articleId!==id));

  const submitOrder = async (staffName) => {
    if (!cart.length) return;
    const newOrder = {
      id:uid(), date:today(), timestamp:Date.now(), staff:staffName, status:"offen",
      items: cart.map(c=>({
        ...c,
        articleName:  articles.find(a=>a.id===c.articleId)?.name||"?",
        supplierName: suppliers.find(s=>s.id===articles.find(a=>a.id===c.articleId)?.supplierId)?.name||"?",
        unit:         articles.find(a=>a.id===c.articleId)?.unit||"",
      })),
    };
    await saveOrders([newOrder,...orderHistory]);
    setCart([]); setShowOrderModal(false);
    notify(`Bestellung #${newOrder.id.slice(0,5).toUpperCase()} erfasst!`);
    setTab("history");
  };

  const markDelivered = async (orderId) => {
    const order = orderHistory.find(o=>o.id===orderId);
    await saveOrders(orderHistory.map(o=>o.id===orderId?{...o,status:"geliefert",deliveredDate:today()}:o));
    if (order) await saveArticles(articles.map(a=>{
      const item=order.items.find(i=>i.articleId===a.id);
      return item?{...a,stock:a.stock+item.qty}:a;
    }));
    notify("Als geliefert markiert & Lager aktualisiert ✓");
  };

  const sup = id => suppliers.find(s=>s.id===id)||{name:"?",color:"#999"};
  const criticalCount = articles.filter(a=>stockStatus(a)==="critical").length;
  const reorderCount  = articles.filter(a=>stockStatus(a)==="reorder").length;

  return (
    <div style={S.root}>
      {/* ── Header ── */}
      <header style={S.header}>
        <div style={S.logo}>
          <span style={S.logoIcon}>⬡</span>
          <div>
            <div style={S.logoTitle}>Kiefer Atelier</div>
            <div style={S.logoSub}>Bestellsystem · Praxis-intern</div>
          </div>
        </div>
        <div style={S.headerRight}>
          {criticalCount>0 && <div style={S.hBadgeRed}   onClick={()=>setTab("lager")}>🔴 {criticalCount} Kritisch</div>}
          {reorderCount>0  && <div style={S.hBadgeOrange} onClick={()=>setTab("lager")}>🟠 {reorderCount} Bestellen</div>}
          {/* BIG SCAN BUTTON */}
          <button style={S.scanBtn} onClick={()=>setShowScanner(true)}>
            <span style={{fontSize:20}}>📷</span> Scannen
          </button>
          {cart.length>0 && <button style={S.cartBtn} onClick={()=>setShowOrderModal(true)}>🛒 ({cart.length})</button>}
        </div>
      </header>

      {/* Toast */}
      {notification && (
        <div style={{...S.toast,
          background: notification.type==="error"?"#e74c3c":notification.type==="warn"?"#e67e22":"#27ae60"
        }}>{notification.msg}</div>
      )}

      {/* ── Legende ── */}
      <div style={S.legend}>
        <span style={S.li}><span style={{...S.dot,background:"#e74c3c"}}/>≤ Sicherheitsbestand = <b>Kritisch</b></span>
        <span style={S.li}><span style={{...S.dot,background:"#e67e22"}}/>≤ Meldebestand = <b>Nachbestellen</b></span>
        <span style={S.li}><span style={{...S.dot,background:"#27ae60"}}/>OK</span>
        <button style={{...S.btnGhost,marginLeft:"auto",fontSize:12,padding:"5px 12px"}} onClick={()=>setShowQRLabels(true)}>
          🖨️ QR-Aufkleber drucken
        </button>
      </div>

      {/* ── Nav ── */}
      <nav style={S.nav}>
        {[
          {id:"lager",      label:"🗃 Lager",           badge:(criticalCount+reorderCount)||null},
          {id:"scan",       label:"📷 Schnell-Scan"},
          {id:"bedarf",     label:"✏️ Bedarf eintragen"},
          {id:"history",    label:"📋 Bestellhistorie"},
          {id:"stammdaten", label:"⚙️ Stammdaten"},
        ].map(t=>(
          <button key={t.id} style={{...S.navBtn,...(tab===t.id?S.navActive:{})}} onClick={()=>setTab(t.id)}>
            {t.label}
            {t.badge?<span style={S.navBadge}>{t.badge}</span>:null}
          </button>
        ))}
      </nav>

      <main style={S.main}>

        {/* ══ LAGER ══ */}
        {tab==="lager" && (
          <div>
            <div style={S.secHead}>
              <h2 style={S.secTitle}>Lagerbestand</h2>
              <button style={S.btnPrimary} onClick={()=>{setEditArticle(null);setShowAddArticle(true);}}>+ Artikel anlegen</button>
            </div>
            {[...new Set(articles.map(a=>a.category))].map(cat=>(
              <div key={cat} style={S.catBlock}>
                <div style={S.catLabel}>{cat}</div>
                <div style={S.tableWrap}>
                  <table style={S.table}>
                    <thead><tr style={S.thead}>
                      <th style={S.th}>Artikel</th>
                      <th style={S.th}>Lieferant</th>
                      <th style={{...S.th,textAlign:"center"}}>Bestand</th>
                      <th style={{...S.th,textAlign:"center",color:"#c0392b"}}>🛡 Sicherheit</th>
                      <th style={{...S.th,textAlign:"center",color:"#e67e22"}}>🔔 Meldebest.</th>
                      <th style={{...S.th,textAlign:"center"}}>Bestellmenge</th>
                      <th style={{...S.th,textAlign:"center"}}>Status</th>
                      <th style={{...S.th,textAlign:"center"}}>QR</th>
                      <th style={S.th}>Aktionen</th>
                    </tr></thead>
                    <tbody>
                      {articles.filter(a=>a.category===cat).map(a=>{
                        const status=stockStatus(a);
                        const s=sup(a.supplierId);
                        return (
                          <tr key={a.id} style={{...S.tr,background:status==="critical"?"#fff0f0":status==="reorder"?"#fffbf0":"white"}}>
                            <td style={S.td}><strong>{a.name}</strong><div style={S.unit}>{a.unit}</div></td>
                            <td style={S.td}><span style={{...S.supTag,background:s.color+"22",color:s.color,border:`1px solid ${s.color}44`}}>{s.name}</span></td>
                            <td style={{...S.td,textAlign:"center"}}>
                              <div style={S.stockRow}>
                                <button style={S.stockBtn} onClick={async()=>await saveArticles(articles.map(x=>x.id===a.id?{...x,stock:Math.max(0,x.stock-1)}:x))}>−</button>
                                <span style={{...S.stockNum,color:status==="critical"?"#e74c3c":status==="reorder"?"#d68910":"#27ae60"}}>{a.stock}</span>
                                <button style={S.stockBtn} onClick={async()=>await saveArticles(articles.map(x=>x.id===a.id?{...x,stock:x.stock+1}:x))}>+</button>
                              </div>
                            </td>
                            <td style={{...S.td,textAlign:"center"}}><span style={{...S.thBadge,background:"#fde8e8",color:"#c0392b",border:"1px solid #f5b7b1"}}>🛡 {a.safetyStock}</span></td>
                            <td style={{...S.td,textAlign:"center"}}><span style={{...S.thBadge,background:"#fef3e2",color:"#d68910",border:"1px solid #f9ca8b"}}>🔔 {a.reorderPoint}</span></td>
                            <td style={{...S.td,textAlign:"center"}}><span style={S.reorderBadge}>{a.reorderQty} {a.unit}</span></td>
                            <td style={{...S.td,textAlign:"center"}}>
                              {status==="critical"&&<span style={S.badgeRed}>🔴 Kritisch</span>}
                              {status==="reorder" &&<span style={S.badgeOrange}>🟠 Bestellen</span>}
                              {status==="ok"      &&<span style={S.badgeGreen}>🟢 OK</span>}
                            </td>
                            <td style={{...S.td,textAlign:"center"}}>
                              <img src={qrUrl(a.id)} alt="QR" style={{width:40,height:40,borderRadius:4,cursor:"pointer"}} title="QR-Code" onClick={()=>setShowQRLabels(true)}/>
                            </td>
                            <td style={S.td}>
                              <div style={{display:"flex",gap:5}}>
                                <button style={S.iconBtn} title="Zur Bestellliste" onClick={()=>addToCart(a,a.reorderQty)}>🛒</button>
                                <button style={S.iconBtn} title="Bearbeiten" onClick={()=>{setEditArticle(a);setShowAddArticle(true);}}>✏️</button>
                                <button style={{...S.iconBtn,color:"#e74c3c"}} onClick={async()=>{if(confirm(`„${a.name}" löschen?`))await saveArticles(articles.filter(x=>x.id!==a.id));}}>🗑</button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ══ SCHNELL-SCAN TAB ══ */}
        {tab==="scan" && (
          <div style={{maxWidth:500,margin:"0 auto",textAlign:"center"}}>
            <h2 style={{...S.secTitle,textAlign:"center",marginBottom:8}}>📷 Schnell-Scan</h2>
            <p style={{color:"#7a92a9",marginBottom:24}}>QR-Code am Regal scannen → Bestand wird automatisch abgebucht</p>

            <button style={{...S.scanBtn,fontSize:18,padding:"20px 40px",borderRadius:16,width:"100%",marginBottom:24,justifyContent:"center"}}
              onClick={()=>setShowScanner(true)}>
              <span style={{fontSize:32}}>📷</span>
              <span>Kamera öffnen & scannen</span>
            </button>

            {/* Manuelle Suche als Fallback */}
            <div style={{background:"white",borderRadius:12,padding:20,boxShadow:"0 1px 6px rgba(0,0,0,.08)",textAlign:"left"}}>
              <div style={{fontWeight:700,fontSize:14,marginBottom:12,color:"#1a2942"}}>🔍 Oder Artikel manuell suchen & abbuchen:</div>
              <ManualBooking articles={articles} suppliers={suppliers} onBook={async(a,qty)=>{
                const newStock=Math.max(0,a.stock-qty);
                const updated=articles.map(x=>x.id===a.id?{...x,stock:newStock}:x);
                await saveArticles(updated);
                const newStatus=stockStatus({...a,stock:newStock});
                if(newStatus==="critical"||newStatus==="reorder"){
                  setCart(prev=>prev.find(c=>c.articleId===a.id)?prev:[...prev,{articleId:a.id,qty:a.reorderQty,note:"Manuell abgebucht",staffName:""}]);
                }
                notify(`✓ ${qty}× „${a.name}" abgebucht · Bestand: ${newStock}`);
              }}/>
            </div>

            {/* Scan-Protokoll */}
            <div style={{background:"white",borderRadius:12,padding:20,marginTop:16,boxShadow:"0 1px 6px rgba(0,0,0,.08)",textAlign:"left"}}>
              <div style={{fontWeight:700,fontSize:14,marginBottom:8,color:"#1a2942"}}>💡 So funktioniert's:</div>
              {[
                ["1","QR-Aufkleber ausdrucken (oben rechts → 🖨️ QR-Aufkleber drucken)"],
                ["2","Aufkleber am jeweiligen Regal / Schublade anbringen"],
                ["3","Beim Entnehmen: App öffnen → Scannen → fertig!"],
                ["4","Bei Meldebestand wird der Artikel automatisch auf die Bestellliste gesetzt"],
              ].map(([n,t])=>(
                <div key={n} style={{display:"flex",gap:12,marginBottom:10,alignItems:"flex-start"}}>
                  <span style={{background:"#1a2942",color:"white",borderRadius:"50%",width:22,height:22,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:700,flexShrink:0}}>{n}</span>
                  <span style={{fontSize:13,color:"#5d7a99"}}>{t}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ BEDARF EINTRAGEN ══ */}
        {tab==="bedarf" && <BedarfView articles={articles} suppliers={suppliers} staff={staff} onAdd={addToCart}/>}

        {/* ══ HISTORY ══ */}
        {tab==="history" && (
          <div>
            <h2 style={S.secTitle}>Bestellhistorie</h2>
            {orderHistory.length===0
              ? <div style={S.empty}>Noch keine Bestellungen erfasst.</div>
              : orderHistory.map(order=>(
                <div key={order.id} style={S.orderCard}>
                  <div style={S.orderHead}>
                    <div><strong>#{order.id.slice(0,5).toUpperCase()}</strong><span style={{color:"#7a92a9"}}> · {order.date} · {order.staff}</span></div>
                    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
                      {order.status==="geliefert"?<span style={S.badgeGreen}>✓ Geliefert{order.deliveredDate?" · "+order.deliveredDate:""}</span>:<span style={S.badgeOrange}>⏳ Offen</span>}
                      {order.status==="offen"&&<button style={S.btnSmall} onClick={()=>markDelivered(order.id)}>Als geliefert markieren</button>}
                      <button style={S.btnSmall} onClick={()=>printOrder(order)}>🖨 Drucken</button>
                    </div>
                  </div>
                  <table style={{...S.table,marginTop:8}}>
                    <thead><tr style={S.thead}><th style={S.th}>Artikel</th><th style={S.th}>Lieferant</th><th style={S.th}>Menge</th><th style={S.th}>Notiz</th></tr></thead>
                    <tbody>{order.items.map((item,i)=>(
                      <tr key={i} style={S.tr}><td style={S.td}>{item.articleName}</td><td style={S.td}>{item.supplierName}</td><td style={S.td}>{item.qty} {item.unit}</td><td style={S.td}>{item.note||"–"}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              ))
            }
          </div>
        )}

        {/* ══ STAMMDATEN ══ */}
        {tab==="stammdaten" && <StammdatenView suppliers={suppliers} staff={staff} onSaveSuppliers={saveSuppliers} onSaveStaff={saveStaff} notify={notify}/>}
      </main>

      {/* ── Modals ── */}
      {showScanner    && <QRScanner onScan={handleScan} onClose={()=>setShowScanner(false)}/>}
      {showQRLabels   && <QRLabelsModal articles={articles} suppliers={suppliers} onClose={()=>setShowQRLabels(false)}/>}
      {scanResult     && (
        <ScanResultModal
          article={scanResult.article} supplier={scanResult.supplier}
          qty={scanQty} setQty={setScanQty}
          onConfirm={confirmScan} onCancel={()=>setScanResult(null)}
        />
      )}
      {showAddArticle && (
        <ArticleModal article={editArticle} suppliers={suppliers}
          onSave={async data=>{
            if(editArticle) await saveArticles(articles.map(a=>a.id===editArticle.id?{...a,...data}:a));
            else await saveArticles([...articles,{id:uid(),...data}]);
            notify(editArticle?"Artikel aktualisiert":"Artikel angelegt");
            setShowAddArticle(false); setEditArticle(null);
          }}
          onClose={()=>{setShowAddArticle(false);setEditArticle(null);}}
        />
      )}
      {showOrderModal && (
        <OrderModal cart={cart} articles={articles} suppliers={suppliers} staff={staff}
          onRemove={removeFromCart} onSubmit={submitOrder}
          onClose={()=>setShowOrderModal(false)}
          onPrint={()=>printCart(cart,articles,suppliers)}
        />
      )}
    </div>
  );
}

// ─── Manual Booking ───────────────────────────────────────────────────────────
function ManualBooking({articles, suppliers, onBook}) {
  const [search, setSearch] = useState("");
  const [qty,    setQty]    = useState(1);
  const [sel,    setSel]    = useState(null);
  const filtered = articles.filter(a=>a.name.toLowerCase().includes(search.toLowerCase())).slice(0,5);
  return (
    <div>
      <input style={{...S.input,marginBottom:8}} placeholder="Artikel suchen..." value={search} onChange={e=>{setSearch(e.target.value);setSel(null);}}/>
      {search && filtered.map(a=>(
        <div key={a.id} style={{...S.listRow,cursor:"pointer",background:sel?.id===a.id?"#eef2ff":"white",borderRadius:8,padding:"8px 10px",marginBottom:4}}
          onClick={()=>{setSel(a);setSearch(a.name);}}>
          <span style={{flex:1,fontSize:13}}>{a.name}</span>
          <span style={{...S.badgeGreen,fontSize:11}}>{a.stock} {a.unit}</span>
        </div>
      ))}
      {sel && (
        <div style={{display:"flex",gap:8,marginTop:8}}>
          <input type="number" min="1" style={{...S.input,width:80,textAlign:"center"}} value={qty} onChange={e=>setQty(Math.max(1,parseInt(e.target.value)||1))}/>
          <button style={{...S.btnPrimary,flex:1}} onClick={()=>{onBook(sel,qty);setSel(null);setSearch("");setQty(1);}}>
            {qty}× abbuchen
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Bedarf View ──────────────────────────────────────────────────────────────
function BedarfView({articles, suppliers, staff, onAdd}) {
  const [search, setSearch] = useState("");
  const [selSt,  setSelSt]  = useState(staff[0]||"");
  const [qtys,   setQtys]   = useState({});
  const [notes,  setNotes]  = useState({});
  const [filter, setFilter] = useState("all");
  const sup = id=>suppliers.find(s=>s.id===id)||{name:"?",color:"#999"};
  const filtered = articles
    .filter(a=>filter==="critical"?stockStatus(a)==="critical":filter==="reorder"?stockStatus(a)==="reorder":true)
    .filter(a=>a.name.toLowerCase().includes(search.toLowerCase()));
  return (
    <div>
      <div style={S.secHead}><h2 style={S.secTitle}>Bedarf eintragen</h2></div>
      <div style={{display:"flex",gap:10,marginBottom:14,flexWrap:"wrap"}}>
        <select style={{...S.input,width:"auto"}} value={selSt} onChange={e=>setSelSt(e.target.value)}>
          {staff.map(s=><option key={s}>{s}</option>)}
        </select>
        <input style={{...S.input,flex:1,minWidth:160}} placeholder="🔍 Suchen..." value={search} onChange={e=>setSearch(e.target.value)}/>
        {[["all","Alle"],["critical","🔴 Kritisch"],["reorder","🟠 Bestellen"]].map(([v,l])=>(
          <button key={v} style={{...S.filterBtn,...(filter===v?S.filterActive:{})}} onClick={()=>setFilter(v)}>{l}</button>
        ))}
      </div>
      <div style={S.tableWrap}>
        <table style={S.table}>
          <thead><tr style={S.thead}>
            <th style={S.th}>Artikel</th><th style={S.th}>Lieferant</th>
            <th style={{...S.th,textAlign:"center"}}>Bestand</th>
            <th style={{...S.th,textAlign:"center"}}>Status</th>
            <th style={{...S.th,textAlign:"center"}}>Menge</th>
            <th style={S.th}>Notiz</th><th style={S.th}></th>
          </tr></thead>
          <tbody>{filtered.map(a=>{
            const st=stockStatus(a); const s=sup(a.supplierId);
            return (
              <tr key={a.id} style={{...S.tr,background:st==="critical"?"#fff0f0":st==="reorder"?"#fffbf0":"white"}}>
                <td style={S.td}><strong>{a.name}</strong><div style={S.unit}>{a.unit}</div></td>
                <td style={S.td}><span style={{...S.supTag,background:s.color+"22",color:s.color,border:`1px solid ${s.color}44`}}>{s.name}</span></td>
                <td style={{...S.td,textAlign:"center",fontWeight:700,color:st==="critical"?"#e74c3c":st==="reorder"?"#d68910":"#27ae60",fontSize:16}}>{a.stock}</td>
                <td style={{...S.td,textAlign:"center"}}>
                  {st==="critical"&&<span style={S.badgeRed}>🔴 Kritisch</span>}
                  {st==="reorder" &&<span style={S.badgeOrange}>🟠 Bestellen</span>}
                  {st==="ok"      &&<span style={S.badgeGreen}>🟢 OK</span>}
                </td>
                <td style={{...S.td,textAlign:"center"}}>
                  <input type="number" min="1" style={{...S.input,width:64,textAlign:"center",padding:"6px 8px"}}
                    value={qtys[a.id]||""} placeholder={String(a.reorderQty)}
                    onChange={e=>setQtys(q=>({...q,[a.id]:e.target.value}))}/>
                </td>
                <td style={S.td}><input style={{...S.input,width:120}} placeholder="Optional..." value={notes[a.id]||""} onChange={e=>setNotes(n=>({...n,[a.id]:e.target.value}))}/></td>
                <td style={S.td}><button style={S.btnPrimary} onClick={()=>{
                  onAdd(a,parseInt(qtys[a.id])||a.reorderQty,notes[a.id]||"",selSt);
                  setQtys(q=>({...q,[a.id]:""})); setNotes(n=>({...n,[a.id]:""}));
                }}>+ Zur Liste</button></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Article Modal ────────────────────────────────────────────────────────────
function ArticleModal({article, suppliers, onSave, onClose}) {
  const [f,setF]=useState({
    name:article?.name||"", supplierId:article?.supplierId||suppliers[0]?.id||"",
    category:article?.category||"", unit:article?.unit||"Pkg",
    stock:article?.stock??0, safetyStock:article?.safetyStock??2,
    reorderPoint:article?.reorderPoint??5, reorderQty:article?.reorderQty??10, price:article?.price||""
  });
  const n=k=>parseInt(f[k])||0;
  return (
    <div style={S.overlay}>
      <div style={S.modal}>
        <h3 style={S.modalTitle}>{article?"Artikel bearbeiten":"Neuer Artikel"}</h3>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          <div style={{gridColumn:"1/-1"}}>
            <label style={S.label}>Artikelname *</label>
            <input style={S.input} value={f.name} onChange={e=>setF(x=>({...x,name:e.target.value}))} placeholder="z.B. Brackets MBT 022"/>
          </div>
          <div><label style={S.label}>Kategorie *</label><input style={S.input} value={f.category} onChange={e=>setF(x=>({...x,category:e.target.value}))} placeholder="Brackets, Bögen..."/></div>
          <div><label style={S.label}>Einheit</label><input style={S.input} value={f.unit} onChange={e=>setF(x=>({...x,unit:e.target.value}))} placeholder="Pkg, Box..."/></div>
          <div style={{gridColumn:"1/-1"}}><label style={S.label}>Lieferant *</label>
            <select style={S.input} value={f.supplierId} onChange={e=>setF(x=>({...x,supplierId:e.target.value}))}>
              {suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div style={{gridColumn:"1/-1",background:"#f7f9fc",borderRadius:10,padding:14}}>
            <div style={{fontWeight:700,fontSize:13,color:"#1a2942",marginBottom:10}}>📊 Bestandsgrenzen</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:10}}>
              <div><label style={S.label}>Bestand</label><input type="number" style={S.input} value={f.stock} onChange={e=>setF(x=>({...x,stock:parseInt(e.target.value)||0}))}/></div>
              <div><label style={{...S.label,color:"#c0392b"}}>🛡 Sicherheit</label><input type="number" style={{...S.input,borderColor:"#f5b7b1"}} value={f.safetyStock} onChange={e=>setF(x=>({...x,safetyStock:parseInt(e.target.value)||0}))}/></div>
              <div><label style={{...S.label,color:"#e67e22"}}>🔔 Meldebestand</label><input type="number" style={{...S.input,borderColor:"#f9ca8b"}} value={f.reorderPoint} onChange={e=>setF(x=>({...x,reorderPoint:parseInt(e.target.value)||0}))}/></div>
              <div><label style={S.label}>Bestellmenge</label><input type="number" style={S.input} value={f.reorderQty} onChange={e=>setF(x=>({...x,reorderQty:parseInt(e.target.value)||1}))}/></div>
            </div>
            <div style={{marginTop:10,padding:"8px 12px",background:"white",borderRadius:8,border:"1px solid #e8edf2",fontSize:12}}>
              🔴 Kritisch ≤{n("safetyStock")} · 🟠 Bestellen ≤{n("reorderPoint")} · 🟢 OK &gt;{n("reorderPoint")}
            </div>
          </div>
        </div>
        <div style={S.modalFooter}>
          <button style={S.btnGhost} onClick={onClose}>Abbrechen</button>
          <button style={S.btnPrimary} onClick={()=>{
            if(!f.name||!f.category)return alert("Bitte Name und Kategorie ausfüllen.");
            if(n("safetyStock")>=n("reorderPoint"))return alert("Sicherheitsbestand muss kleiner als Meldebestand sein!");
            onSave({...f,stock:n("stock"),safetyStock:n("safetyStock"),reorderPoint:n("reorderPoint"),reorderQty:n("reorderQty")});
          }}>Speichern</button>
        </div>
      </div>
    </div>
  );
}

// ─── Order Modal ──────────────────────────────────────────────────────────────
function OrderModal({cart,articles,suppliers,staff,onRemove,onSubmit,onClose,onPrint}) {
  const [selSt,setSelSt]=useState(staff[0]||"");
  const sup=id=>suppliers.find(s=>s.id===id)||{name:"?"};
  return (
    <div style={S.overlay}>
      <div style={{...S.modal,maxWidth:700}}>
        <h3 style={S.modalTitle}>🛒 Bestellliste abschließen</h3>
        <div style={{marginBottom:14}}><label style={S.label}>Erfasst von:</label>
          <select style={S.input} value={selSt} onChange={e=>setSelSt(e.target.value)}>{staff.map(s=><option key={s}>{s}</option>)}</select>
        </div>
        <table style={S.table}>
          <thead><tr style={S.thead}><th style={S.th}>Artikel</th><th style={S.th}>Lieferant</th><th style={S.th}>Menge</th><th style={S.th}>Notiz</th><th style={S.th}></th></tr></thead>
          <tbody>{cart.map(c=>{
            const a=articles.find(x=>x.id===c.articleId); const s=sup(a?.supplierId);
            return <tr key={c.articleId} style={S.tr}><td style={S.td}>{a?.name}</td><td style={S.td}>{s.name}</td><td style={S.td}>{c.qty} {a?.unit}</td><td style={S.td}>{c.note||"–"}</td><td style={S.td}><button style={{...S.iconBtn,color:"#e74c3c"}} onClick={()=>onRemove(c.articleId)}>✕</button></td></tr>;
          })}</tbody>
        </table>
        <div style={S.modalFooter}>
          <button style={S.btnGhost} onClick={onClose}>Abbrechen</button>
          <button style={S.btnGhost} onClick={onPrint}>🖨 Drucken</button>
          <button style={S.btnPrimary} onClick={()=>onSubmit(selSt)}>✓ Bestellung erfassen</button>
        </div>
      </div>
    </div>
  );
}

// ─── Stammdaten ───────────────────────────────────────────────────────────────
function StammdatenView({suppliers,staff,onSaveSuppliers,onSaveStaff,notify}) {
  const [ns,setNs]=useState({name:"",color:"#0057a8"}); const [nst,setNst]=useState("");
  return (
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:24}}>
      <div style={S.card}>
        <h3 style={S.cardTitle}>Lieferanten</h3>
        {suppliers.map(s=>(
          <div key={s.id} style={S.listRow}><span style={{...S.colorDot,background:s.color}}/><span style={{flex:1}}>{s.name}</span>
            <button style={{...S.iconBtn,color:"#e74c3c"}} onClick={async()=>{await onSaveSuppliers(suppliers.filter(x=>x.id!==s.id));notify("Gelöscht");}}>✕</button>
          </div>
        ))}
        <div style={{display:"flex",gap:8,marginTop:12}}>
          <input style={{...S.input,flex:1}} value={ns.name} placeholder="Name" onChange={e=>setNs(x=>({...x,name:e.target.value}))}/>
          <input type="color" style={{width:40,height:36,border:"1px solid #ddd",borderRadius:6,cursor:"pointer"}} value={ns.color} onChange={e=>setNs(x=>({...x,color:e.target.value}))}/>
          <button style={S.btnPrimary} onClick={async()=>{if(!ns.name)return;await onSaveSuppliers([...suppliers,{id:"s"+uid(),...ns}]);setNs({name:"",color:"#0057a8"});notify("Hinzugefügt");}}>+</button>
        </div>
      </div>
      <div style={S.card}>
        <h3 style={S.cardTitle}>Mitarbeiterinnen</h3>
        {staff.map((s,i)=>(
          <div key={i} style={S.listRow}><span style={{flex:1}}>👤 {s}</span>
            <button style={{...S.iconBtn,color:"#e74c3c"}} onClick={async()=>{await onSaveStaff(staff.filter((_,j)=>j!==i));notify("Entfernt");}}>✕</button>
          </div>
        ))}
        <div style={{display:"flex",gap:8,marginTop:12}}>
          <input style={{...S.input,flex:1}} value={nst} placeholder="Name" onChange={e=>setNst(e.target.value)}
            onKeyDown={async e=>{if(e.key==="Enter"&&nst.trim()){await onSaveStaff([...staff,nst.trim()]);setNst("");notify("Hinzugefügt");}}}/>
          <button style={S.btnPrimary} onClick={async()=>{if(!nst.trim())return;await onSaveStaff([...staff,nst.trim()]);setNst("");notify("Hinzugefügt");}}>+</button>
        </div>
      </div>
    </div>
  );
}

// ─── Print ────────────────────────────────────────────────────────────────────
function printOrder(order) {
  const rows=order.items.map(i=>`<tr><td>${i.articleName}</td><td>${i.supplierName}</td><td>${i.qty} ${i.unit}</td><td>${i.note||"–"}</td></tr>`).join("");
  const w=window.open("","_blank");
  w.document.write(`<html><head><title>Bestellung</title><style>body{font-family:sans-serif;padding:24px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:8px}</style></head><body><h2>KFO Bestellliste – ${order.date}</h2><p>Erfasst: <strong>${order.staff}</strong></p><table><thead><tr><th>Artikel</th><th>Lieferant</th><th>Menge</th><th>Notiz</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
  w.document.close(); w.print();
}
function printCart(cart,articles,suppliers) {
  const rows=cart.map(c=>{const a=articles.find(x=>x.id===c.articleId);const s=suppliers.find(x=>x.id===a?.supplierId);return `<tr><td>${a?.name}</td><td>${s?.name}</td><td>${c.qty} ${a?.unit}</td><td>${c.note||"–"}</td></tr>`;}).join("");
  const w=window.open("","_blank");
  w.document.write(`<html><head><title>Bestellliste</title><style>body{font-family:sans-serif;padding:24px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:8px}</style></head><body><h2>KFO Bestellliste – ${new Date().toLocaleDateString("de-DE")}</h2><table><thead><tr><th>Artikel</th><th>Lieferant</th><th>Menge</th><th>Notiz</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
  w.document.close(); w.print();
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const S = {
  root:        {fontFamily:"'DM Sans','Segoe UI',sans-serif",background:"#f0f4f8",minHeight:"100vh",color:"#2c3e50"},
  header:      {background:"#1a2942",color:"white",padding:"12px 20px",display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10},
  logo:        {display:"flex",alignItems:"center",gap:12},
  logoIcon:    {fontSize:24,color:"#4fc3f7"},
  logoTitle:   {fontWeight:700,fontSize:16},
  logoSub:     {fontSize:11,color:"#90caf9",marginTop:1},
  headerRight: {display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"},
  hBadgeRed:   {background:"#e74c3c",color:"white",padding:"5px 12px",borderRadius:20,fontSize:12,cursor:"pointer",fontWeight:700},
  hBadgeOrange:{background:"#e67e22",color:"white",padding:"5px 12px",borderRadius:20,fontSize:12,cursor:"pointer",fontWeight:700},
  scanBtn:     {background:"#4fc3f7",color:"#0d1b2e",border:"none",padding:"8px 18px",borderRadius:20,cursor:"pointer",fontWeight:800,fontSize:14,display:"flex",alignItems:"center",gap:8},
  cartBtn:     {background:"#27ae60",color:"white",border:"none",padding:"8px 16px",borderRadius:20,cursor:"pointer",fontWeight:700,fontSize:14},
  toast:       {position:"fixed",top:72,right:20,color:"white",padding:"12px 18px",borderRadius:10,fontWeight:600,zIndex:999,boxShadow:"0 4px 20px rgba(0,0,0,.25)",maxWidth:360,fontSize:13},
  legend:      {background:"white",borderBottom:"1px solid #e8edf2",padding:"7px 20px",display:"flex",gap:16,alignItems:"center",flexWrap:"wrap",fontSize:12},
  li:          {display:"flex",alignItems:"center",gap:5},
  dot:         {width:9,height:9,borderRadius:"50%",flexShrink:0},
  nav:         {background:"white",borderBottom:"2px solid #e8edf2",display:"flex",padding:"0 20px",overflowX:"auto"},
  navBtn:      {background:"none",border:"none",padding:"12px 16px",cursor:"pointer",fontSize:13,fontWeight:500,color:"#5d7a99",borderBottom:"3px solid transparent",whiteSpace:"nowrap"},
  navActive:   {color:"#1a2942",borderBottomColor:"#1a2942",fontWeight:700},
  navBadge:    {background:"#e74c3c",color:"white",borderRadius:10,padding:"2px 6px",fontSize:10,marginLeft:5,fontWeight:700},
  main:        {padding:"20px",maxWidth:1300,margin:"0 auto"},
  secHead:     {display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16,flexWrap:"wrap",gap:10},
  secTitle:    {fontSize:20,fontWeight:700,margin:0,color:"#1a2942"},
  catBlock:    {marginBottom:24},
  catLabel:    {fontSize:11,fontWeight:700,textTransform:"uppercase",letterSpacing:1,color:"#7a92a9",marginBottom:6,padding:"0 4px"},
  tableWrap:   {background:"white",borderRadius:12,overflow:"hidden",boxShadow:"0 1px 6px rgba(0,0,0,.08)"},
  table:       {width:"100%",borderCollapse:"collapse",fontSize:13},
  thead:       {background:"#f7f9fc"},
  th:          {padding:"9px 12px",textAlign:"left",fontWeight:600,color:"#5d7a99",fontSize:12,borderBottom:"1px solid #e8edf2"},
  tr:          {borderBottom:"1px solid #f0f4f8"},
  td:          {padding:"9px 12px",verticalAlign:"middle"},
  unit:        {fontSize:11,color:"#aab8c8",marginTop:2},
  stockRow:    {display:"flex",alignItems:"center",gap:6,justifyContent:"center"},
  stockBtn:    {width:22,height:22,borderRadius:5,border:"1px solid #d0dae8",background:"#f0f4f8",cursor:"pointer",fontWeight:700,fontSize:12},
  stockNum:    {minWidth:28,textAlign:"center",fontSize:17,fontWeight:700},
  thBadge:     {padding:"3px 8px",borderRadius:10,fontSize:12,fontWeight:700},
  reorderBadge:{background:"#eef2ff",color:"#3730a3",padding:"3px 9px",borderRadius:10,fontSize:12,fontWeight:600},
  supTag:      {padding:"3px 8px",borderRadius:12,fontSize:12,fontWeight:600},
  badgeRed:    {background:"#fde8e8",color:"#c0392b",padding:"4px 9px",borderRadius:12,fontSize:12,fontWeight:700,whiteSpace:"nowrap"},
  badgeOrange: {background:"#fef3e2",color:"#d68910",padding:"4px 9px",borderRadius:12,fontSize:12,fontWeight:700,whiteSpace:"nowrap"},
  badgeGreen:  {background:"#e8f8f0",color:"#1e8449",padding:"4px 9px",borderRadius:12,fontSize:12,fontWeight:700,whiteSpace:"nowrap"},
  iconBtn:     {background:"none",border:"1px solid #e8edf2",borderRadius:6,padding:"4px 7px",cursor:"pointer",fontSize:13},
  btnPrimary:  {background:"#1a2942",color:"white",border:"none",padding:"8px 16px",borderRadius:8,cursor:"pointer",fontWeight:600,fontSize:13},
  btnGhost:    {background:"none",border:"1px solid #d0dae8",color:"#2c3e50",padding:"8px 16px",borderRadius:8,cursor:"pointer",fontWeight:600,fontSize:13},
  btnSmall:    {background:"#f0f4f8",border:"1px solid #d0dae8",color:"#2c3e50",padding:"4px 10px",borderRadius:6,cursor:"pointer",fontSize:12,fontWeight:600},
  filterBtn:   {background:"#f0f4f8",border:"1px solid #d0dae8",color:"#5d7a99",padding:"5px 11px",borderRadius:8,cursor:"pointer",fontSize:12,fontWeight:600},
  filterActive:{background:"#1a2942",color:"white",border:"1px solid #1a2942",padding:"5px 11px",borderRadius:8,cursor:"pointer",fontSize:12,fontWeight:600},
  input:       {width:"100%",padding:"8px 10px",border:"1px solid #d0dae8",borderRadius:8,fontSize:13,outline:"none",boxSizing:"border-box",background:"white"},
  label:       {display:"block",marginBottom:4,fontWeight:600,fontSize:12,color:"#5d7a99"},
  overlay:     {position:"fixed",inset:0,background:"rgba(20,35,58,.55)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100,padding:16},
  modal:       {background:"white",borderRadius:16,padding:24,width:"100%",maxWidth:520,maxHeight:"92vh",overflowY:"auto",boxShadow:"0 20px 60px rgba(0,0,0,.25)"},
  modalTitle:  {margin:"0 0 16px",fontSize:18,fontWeight:700,color:"#1a2942"},
  modalFooter: {display:"flex",justifyContent:"flex-end",gap:10,marginTop:16},
  card:        {background:"white",borderRadius:12,padding:18,boxShadow:"0 1px 6px rgba(0,0,0,.08)"},
  cardTitle:   {margin:"0 0 12px",fontSize:15,fontWeight:700,color:"#1a2942"},
  listRow:     {display:"flex",alignItems:"center",gap:10,padding:"7px 0",borderBottom:"1px solid #f0f4f8"},
  colorDot:    {width:11,height:11,borderRadius:"50%",flexShrink:0},
  empty:       {textAlign:"center",padding:48,color:"#7a92a9",fontSize:15},
  orderCard:   {background:"white",borderRadius:12,padding:16,marginBottom:12,boxShadow:"0 1px 6px rgba(0,0,0,.08)"},
  orderHead:   {display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8},
};
