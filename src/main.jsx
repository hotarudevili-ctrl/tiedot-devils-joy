import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BookOpen, Users, Map, Sparkles, Search, Plus, LogIn, LogOut, MessageCircle, Shield, Menu, X, ChevronRight, Globe2, ImagePlus, FileText, ShieldCheck, Copyright } from 'lucide-react';
import { supabase, isSupabaseConfigured } from './supabase';
import BackupManager from './BackupManager';
import './style.css';

const sections = [
  { id: 'characters', label: 'Nhân vật', icon: Users, table: 'characters', subtitle: 'Những linh hồn làm nên câu chuyện' },
  { id: 'origins', label: 'Xuất thân', icon: Globe2, table: 'origins', subtitle: 'Thế giới, gia tộc và nơi các nhân vật bắt nguồn' },
  { id: 'factions', label: 'Thế lực', icon: Shield, table: 'factions', subtitle: 'Gia tộc, tổ chức và những thế lực' },
  { id: 'locations', label: 'Địa điểm', icon: Map, table: 'locations', subtitle: 'Những vùng đất của các thế giới' },
  { id: 'lore', label: 'Tư liệu', icon: BookOpen, table: 'lore_entries', subtitle: 'Lịch sử, bí mật và truyền thuyết' },
];
const fields = {
  characters: [{key:'name',label:'Tên nhân vật',required:true},{key:'title',label:'Danh hiệu'},{key:'summary',label:'Tóm tắt'}],
  origins: [{key:'name',label:'Tên nơi xuất thân',required:true},{key:'description',label:'Mô tả'}],
  factions: [{key:'name',label:'Tên thế lực',required:true},{key:'description',label:'Mô tả'}],
  locations: [{key:'name',label:'Tên địa điểm',required:true},{key:'region',label:'Khu vực'},{key:'description',label:'Mô tả'}],
  lore_entries: [{key:'title',label:'Tiêu đề',required:true},{key:'category',label:'Thể loại'},{key:'content',label:'Nội dung'}],
};
function App() {
  const [section,setSection]=useState('characters');
  const [items,setItems]=useState([]);
  const [origins,setOrigins]=useState([]);
  const [locations,setLocations]=useState([]);
  const [charactersAtLocation,setCharactersAtLocation]=useState([]);
  const [pendingCharacterId,setPendingCharacterId]=useState(null);
  const [locationExtra,setLocationExtra]=useState({climate:'',terrain:'',architecture:'',landmarks:'',culture:'',history:''});
  const [originFilter,setOriginFilter]=useState('all');
  const [selected,setSelected]=useState(null);
  const [search,setSearch]=useState('');
  const [session,setSession]=useState(null);
  const [isOwner,setIsOwner]=useState(false);
  const [authOpen,setAuthOpen]=useState(false);
  const [authMode,setAuthMode]=useState('in');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [editor,setEditor]=useState(false);
  const [draft,setDraft]=useState({});
  const [avatarFile,setAvatarFile]=useState(null);
  const [avatarPreview,setAvatarPreview]=useState('');
  const [characterExtra,setCharacterExtra]=useState({age:'',clan:'',rank:'',demon_lineage:'',celestial_lineage:'',relationships:[],powers:[],appearance:'',personality:'',biography:''});
  const [comments,setComments]=useState([]);
  const [comment,setComment]=useState('');
  const [mobileNav,setMobileNav]=useState(false);
  const [legalOpen,setLegalOpen]=useState(false);
  const active=sections.find(s=>s.id===section) || sections[0];
  const pageTitle=legalOpen?'Bản quyền & Quy định sử dụng':active.label;
  const owner=isOwner;

  useEffect(()=>{
    if(!supabase) return;
    let active=true;
    const syncOwner=async(currentSession)=>{
      if(!currentSession){if(active)setIsOwner(false);return;}
      const {data,error}=await supabase.rpc('is_site_owner');
      if(!active)return;
      if(error){
        setIsOwner(false);
        setNotice('Không kiểm tra được quyền Owner: '+error.message);
        return;
      }
      setIsOwner(data===true);
      if(data!==true)setNotice('Bạn đã đăng nhập nhưng hệ thống chưa nhận diện quyền Owner. Hãy tải lại trang sau khi kiểm tra cấu hình.');
    };
    supabase.auth.getSession().then(({data,error})=>{
      if(!active)return;
      if(error){setNotice('Không đọc được phiên đăng nhập: '+error.message);return;}
      setSession(data.session);
      syncOwner(data.session);
    });
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>{
      if(!active)return;
      setSession(s);
      // Run the RPC after the auth callback has returned to avoid holding the auth lock.
      Promise.resolve().then(()=>syncOwner(s));
    });
    return ()=>{active=false;subscription.unsubscribe();};
  },[]);
  useEffect(()=>{if(!legalOpen){loadItems();if(section!=='characters'||!pendingCharacterId)setSelected(null);}},[section,legalOpen]);
  useEffect(()=>{if(section!=='characters'||!pendingCharacterId||!supabase)return;let cancelled=false;(async()=>{const {data,error}=await supabase.from('characters').select('*, origin:origins(name,category), location:locations(name,region)').eq('id',pendingCharacterId).single();if(cancelled)return;if(error){setNotice('Không mở được hồ sơ nhân vật: '+error.message);return;}setSelected(data);setPendingCharacterId(null);})();return()=>{cancelled=true;};},[section,pendingCharacterId]);
  useEffect(()=>{loadOrigins();loadLocations();},[]);
  useEffect(()=>{if(selected)loadComments(selected.id);if(section==='locations'&&selected?.id)loadCharactersAtLocation(selected.id);else setCharactersAtLocation([]);},[selected,section]);
  async function loadItems(){
    if(!supabase){setItems([]);return;}
    const selection=section==='characters'?'*, origin:origins(name,category), location:locations(name,region)':section==='locations'?'*, origin:origins(name,category)':'*';
    const {data,error}=await supabase.from(active.table).select(selection).order('created_at',{ascending:false});
    if(error){setNotice(error.message);return;} setItems(data||[]);
  }
  async function loadOrigins(){if(!supabase)return;const {data,error}=await supabase.from('origins').select('id,name,category,parent_id').order('name');if(!error)setOrigins(data||[]);}
  async function loadLocations(){if(!supabase)return;const {data,error}=await supabase.from('locations').select('id,name,region,origin_id').order('name');if(!error)setLocations(data||[]);}
  async function loadCharactersAtLocation(id){if(!supabase)return;const {data,error}=await supabase.from('characters').select('id,name,title,avatar_url').eq('location_id',id).order('name');if(!error)setCharactersAtLocation(data||[]);}
  function openRelatedCharacter(id){setSearch('');setPendingCharacterId(id);setSection('characters');setMobileNav(false);}
  async function loadComments(id){
    if(!supabase||section==='origins')return;
    const {data,error}=await supabase.from('comments').select('*').eq('target_type',section==='lore'?'lore':section.slice(0,-1)).eq('target_id',id).order('created_at',{ascending:true});
    if(!error)setComments(data||[]);
  }
  async function authenticate(e){
    e.preventDefault();setBusy(true);setNotice('');
    const fn=authMode==='in'?supabase.auth.signInWithPassword({email,password}):supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin}});
    const {error}=await fn;setBusy(false);
    setNotice(error?error.message:(authMode==='in'?'Đăng nhập thành công.':'Đã gửi email xác nhận nếu dự án yêu cầu.'));
    if(!error)setAuthOpen(false);
  }
  async function signOut(){await supabase.auth.signOut();setSession(null);setNotice('Bạn đã đăng xuất.');}
  function startNew(){setDraft({});setAvatarFile(null);setAvatarPreview('');setCharacterExtra({age:'',clan:'',rank:'',demon_lineage:'',celestial_lineage:'',relationships:[],powers:[],appearance:'',personality:'',biography:''});setLocationExtra({climate:'',terrain:'',architecture:'',landmarks:'',culture:'',history:''});setEditor(true);}
  function startEdit(item){setDraft(item);setAvatarFile(null);setAvatarPreview(item.avatar_url||'');const p=item.profile||{};setCharacterExtra({age:p.age||'',clan:p.clan||'',rank:p.rank||'',demon_lineage:p.demon_lineage||'',celestial_lineage:p.celestial_lineage||'',relationships:Array.isArray(p.relationships)?p.relationships:[],powers:Array.isArray(p.powers)?p.powers:[],appearance:p.appearance||'',personality:p.personality||'',biography:p.biography||''});setLocationExtra({climate:item.details?.climate||'',terrain:item.details?.terrain||'',architecture:item.details?.architecture||'',landmarks:item.details?.landmarks||'',culture:item.details?.culture||'',history:item.details?.history||''});setEditor(true);}
  async function saveItem(e){
    e.preventDefault();setBusy(true);
    const payload={...draft};delete payload.id;delete payload.created_at;delete payload.updated_at;delete payload.origin;delete payload.location;
    if(section==='characters'){payload.profile={...(draft.profile||{}),...characterExtra,relationships:characterExtra.relationships.filter(r=>(r.name||'').trim()||(r.relation||'').trim()||(r.description||'').trim()),powers:characterExtra.powers.filter(p=>(p.name||'').trim()||(p.description||'').trim())};}
    if(section==='locations'){payload.details={...(draft.details||{}),...locationExtra};}
    let savedId=draft.id;
    let saveResult;
    if(draft.id) saveResult=await supabase.from(active.table).update(payload).eq('id',draft.id).select().single();
    else saveResult=await supabase.from(active.table).insert(payload).select().single();
    if(saveResult.error){setBusy(false);setNotice(saveResult.error.message);return;}
    savedId=saveResult.data?.id||savedId;
    if(section==='characters'&&avatarFile&&savedId){
      const extension=avatarFile.type==='image/png'?'png':avatarFile.type==='image/webp'?'webp':avatarFile.type==='image/gif'?'gif':'jpg';
      const filePath=`${savedId}/card-${Date.now()}.${extension}`;
      const {error:uploadError}=await supabase.storage.from('character-cards').upload(filePath,avatarFile,{upsert:true,contentType:avatarFile.type,cacheControl:'3600'});
      if(uploadError){setBusy(false);setNotice('Hồ sơ đã lưu nhưng ảnh chưa tải lên được: '+uploadError.message);await loadItems();return;}
      const {data:publicData}=supabase.storage.from('character-cards').getPublicUrl(filePath);
      const {error:imageError}=await supabase.from('characters').update({avatar_url:publicData.publicUrl}).eq('id',savedId);
      if(imageError){setBusy(false);setNotice('Ảnh đã tải lên nhưng chưa liên kết được với hồ sơ: '+imageError.message);return;}
    }
    setBusy(false);setEditor(false);setAvatarFile(null);setNotice('Đã lưu thay đổi.');await loadItems();if(section==='origins')await loadOrigins();if(section==='locations')await loadLocations();
    if(selected?.id===savedId){const {data}=await supabase.from(active.table).select(section==='characters'?'*, origin:origins(name,category), location:locations(name,region)':section==='locations'?'*, origin:origins(name,category)':'*').eq('id',savedId).single();setSelected(data);}
  }
  async function addComment(e){
    e.preventDefault();if(!comment.trim()||!session)return;
    const {error}=await supabase.from('comments').insert({author_id:session.user.id,target_type:section==='lore'?'lore':section.slice(0,-1),target_id:selected.id,body:comment.trim()});
    if(error){setNotice(error.message);return;}setComment('');loadComments(selected.id);
  }
  const filtered=useMemo(()=>items.filter(x=>(x.name||x.title||'').toLowerCase().includes(search.toLowerCase())&&(section!=='characters'||originFilter==='all'||x.origin_id===originFilter)),[items,search,section,originFilter]);
  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?'open':''}`}>
      <div className="brand"><div className="brand-mark"><Sparkles size={21}/></div><div><b>TIEDOT</b><small>DEVIL’S JOY ARCHIVE</small></div><button className="mobile-close" onClick={()=>setMobileNav(false)}><X/></button></div>
      <div className="world-label">WORLD DATABASE</div>
      <nav>{sections.map(s=><button key={s.id} className={!legalOpen&&section===s.id?'nav-item active':'nav-item'} onClick={()=>{setLegalOpen(false);setSection(s.id);setMobileNav(false);}}><s.icon size={18}/><span>{s.label}</span><ChevronRight size={15}/></button>)}<button className={legalOpen?'nav-item active':'nav-item'} onClick={()=>{setLegalOpen(true);setMobileNav(false);}}><FileText size={18}/><span>Bản quyền</span><ChevronRight size={15}/></button></nav>
      <div className="sidebar-bottom"><div className="status-dot"/> <span>THE ARCHIVE IS OPEN</span><small>Version 1.0 · Devil’s Joy</small></div>
    </aside>
    {mobileNav&&<button className="scrim" onClick={()=>setMobileNav(false)} aria-label="Đóng menu"/>}
    <main className="main">
      <header className="topbar"><button className="menu-btn" onClick={()=>setMobileNav(true)}><Menu/></button><div className="breadcrumb">Tiedot <span>/</span> {pageTitle}</div><div className="account"><BackupManager supabase={supabase} owner={owner}/>{session?<><span className="user-email">{session.user.email}</span>{owner&&<span className="owner-label">OWNER</span>}<button className="icon-btn" title="Đăng xuất" onClick={signOut}><LogOut size={17}/></button></>:<button className="login-btn" onClick={()=>setAuthOpen(true)}><LogIn size={16}/> Đăng nhập</button>}</div></header>
      <section className="hero"><div className="eyebrow"><span/> PERSONAL WORLD ARCHIVE</div><h1>Devil’s Joy <i>—</i> {pageTitle}</h1><p>{legalOpen?'Thông tin tác giả, quyền tác giả và cách sử dụng tư liệu trong kho lưu trữ.':active.subtitle+'. Một nơi để lưu giữ mọi mảnh ghép của thế giới.'}</p><div className="hero-rule"/></section>
      {!isSupabaseConfigured&&<div className="notice warning">Cần cấu hình biến môi trường Supabase trước khi dữ liệu trực tuyến hoạt động.</div>}
      {notice&&<div className="notice" role="status">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
      {legalOpen?<section className="legal-page">
        <div className="legal-intro"><div className="legal-mark"><Copyright size={25}/></div><div><span className="eyebrow">AUTHOR & COPYRIGHT</span><h2>Devil’s Joy</h2><p>Tác giả: <strong>Tiểu Hotaru</strong></p></div></div>
        <section className="legal-card"><div className="legal-card-heading"><ShieldCheck size={19}/><h3>Thông báo bản quyền</h3></div>
          <p><strong>© 2026 Tiểu Hotaru — Devil’s Joy. All rights reserved.</strong></p>
          <p>Devil’s Joy là dự án sáng tác độc lập của tác giả sử dụng bút danh Tiểu Hotaru. Các nội dung do tác giả trực tiếp sáng tạo và thể hiện trong dự án — bao gồm văn bản truyện, hồ sơ nhân vật, thế giới quan, lịch sử, bản đồ, thiết kế và tranh minh họa — được bảo hộ theo quy định pháp luật về quyền tác giả hiện hành, trong phạm vi quyền thuộc về tác giả.</p>
          <p>Thông báo này không khẳng định quyền sở hữu đối với tài sản, tư liệu hoặc thành phần của bên thứ ba được sử dụng hợp pháp trong dự án.</p>
        </section>
        <section className="legal-card"><div className="legal-card-heading"><FileText size={19}/><h3>Quy định sử dụng nội dung</h3></div>
          <ol className="legal-rules">
            <li><strong>Không tự nhận là tác giả:</strong> Không được trình bày nội dung, nhân vật, thiết kế hoặc tư liệu sáng tạo của Devil’s Joy như sản phẩm do mình tạo ra.</li>
            <li><strong>Không sao chép hoặc đăng lại:</strong> Không sao chép đáng kể, phát hành lại hoặc phân phối nội dung của dự án trên nền tảng khác khi chưa có sự cho phép của chủ thể quyền tương ứng.</li>
            <li><strong>Không sử dụng thương mại khi chưa được phép:</strong> Không khai thác văn bản, hình minh họa, thiết kế hoặc tài sản sáng tạo thuộc Devil’s Joy cho mục đích thương mại nếu chưa được cho phép bằng văn bản.</li>
            <li><strong>Trích dẫn có ghi nguồn:</strong> Việc trích dẫn ngắn cho mục đích bình luận, giới thiệu hoặc nghiên cứu phải tuân thủ các ngoại lệ và điều kiện theo pháp luật; cần ghi rõ nguồn và không thay thế việc khai thác tác phẩm gốc.</li>
            <li><strong>Xin phép trước khi chuyển thể:</strong> Việc chuyển thể, phóng tác, dịch thuật hoặc tạo sản phẩm phái sinh từ nội dung được bảo hộ cần có sự đồng ý của chủ thể quyền, trừ trường hợp pháp luật có quy định ngoại lệ.</li>
          </ol>
        </section>
        <section className="legal-card"><div className="legal-card-heading"><ShieldCheck size={19}/><h3>Phạm vi và lưu ý</h3></div>
          <p>Ý tưởng, chủ đề, phương pháp hoặc khái niệm chung không tự động trở thành đối tượng độc quyền của quyền tác giả. Quyền tác giả bảo hộ cách thể hiện cụ thể của tác phẩm theo quy định pháp luật.</p>
          <p>Nếu bạn muốn xin phép sử dụng nội dung, vui lòng liên hệ tác giả qua kênh liên hệ chính thức được công bố cùng dự án. Việc xem hoặc truy cập Tiedot không đồng nghĩa với việc được chuyển giao quyền sở hữu hay quyền sử dụng nội dung.</p>
          <p className="legal-note">Trang này cung cấp thông tin và quy tắc sử dụng của dự án; không thay thế tư vấn pháp lý hoặc giấy chứng nhận đăng ký quyền tác giả.</p>
        </section>
        <p className="legal-signature">Được sáng tạo và lưu giữ bởi <strong>Tiểu Hotaru</strong>.</p>
      </section>:<>      <div className="toolbar"><div className="toolbar-filters"><div className="searchbox"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={`Tìm trong ${active.label.toLowerCase()}...`}/></div>{section==='characters'&&<select className="origin-filter" value={originFilter} onChange={e=>setOriginFilter(e.target.value)}><option value="all">Tất cả xuất thân</option><option value="">Chưa phân nhóm</option>{origins.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>}</div>{owner&&<button className="primary-btn" onClick={startNew}><Plus size={17}/> Thêm mới</button>}</div>
      <div className="content-grid"><section className="list-panel"><div className="panel-heading"><div><span className="eyebrow">CATALOGUE</span><h2>{active.label}</h2></div><span className="count">{filtered.length} mục</span></div>
        {filtered.length===0?<div className="empty"><div className="empty-icon"><BookOpen/></div><h3>Trang lưu trữ còn đang chờ</h3><p>Những câu chuyện đầu tiên sẽ xuất hiện tại đây.</p></div>:<div className="item-list">{filtered.map(item=><button key={item.id} className={selected?.id===item.id?'item-card selected':'item-card'} onClick={()=>setSelected(item)}>{section==='characters'&&item.avatar_url?<img className="character-thumb" src={item.avatar_url} alt=""/>:<span className="item-symbol"><Sparkles size={16}/></span>}<span className="item-copy"><b>{item.name||item.title}</b><small>{section==='characters'?(item.origin?.name||item.title||item.summary||'Chưa phân nhóm xuất thân'):section==='locations'?(item.origin?.name||item.region||'Chưa gắn với thế giới'):item.title&&item.name?item.title:(item.region||item.category||item.summary||item.description||'Chưa có mô tả')}</small></span><ChevronRight size={17}/></button>)}</div>}
      </section>
      <section className="detail-panel">{selected?<><div className="detail-top"><span className="eyebrow">ARCHIVE ENTRY</span>{owner&&<button className="text-btn" onClick={()=>startEdit(selected)}>Chỉnh sửa</button>}</div>{section==='characters'&&selected.avatar_url&&<img className="character-card-image" src={selected.avatar_url} alt={selected.name||'Thẻ nhân vật'}/>}<h2>{selected.name||selected.title}</h2>{selected.title&&selected.name&&<h3>{selected.title}</h3>}<p className="detail-description">{selected.summary||selected.description||selected.content||'Chưa có nội dung được ghi chép.'}</p>
        {section==='characters'&&selected.origin&&<div className="origin-chip"><Globe2 size={14}/> Xuất thân: <b>{selected.origin.name}</b><small>{selected.origin.category}</small></div>}
        {section==='characters'&&selected.location&&<div className="origin-chip"><Map size={14}/> Địa điểm: <b>{selected.location.name}</b>{selected.location.region&&<small>{selected.location.region}</small>}</div>}
        {section==='locations'&&selected.origin&&<div className="origin-chip"><Globe2 size={14}/> Thuộc: <b>{selected.origin.name}</b></div>}
        {section==='locations'&&selected.details&&<div className="profile-sections">{[['Khí hậu',selected.details.climate],['Địa hình',selected.details.terrain],['Kiến trúc',selected.details.architecture],['Địa danh nổi bật',selected.details.landmarks],['Văn hóa & cư dân',selected.details.culture],['Lịch sử',selected.details.history]].filter(x=>x[1]).map(([heading,value])=><section className="profile-block" key={heading}><h4>{heading}</h4><p>{value}</p></section>)}</div>}
        {section==='locations'&&<section className="profile-block"><h4>NHÂN VẬT LIÊN QUAN · {charactersAtLocation.length}</h4>{charactersAtLocation.length?charactersAtLocation.map(c=><button type="button" className="relation-row related-character-link" key={c.id} onClick={()=>openRelatedCharacter(c.id)}><span className="related-character-copy"><b>{c.name}</b>{c.title&&<span>{c.title}</span>}</span><ChevronRight size={16}/></button>):<p>Chưa có nhân vật nào được gắn với địa điểm này.</p>}</section>}
        {section==='origins'&&<div className="profile-block"><h4>PHÂN LOẠI</h4><p>{selected.category||'Chưa phân loại'}</p></div>}
        {section==='characters'&&selected.profile&&<div className="profile-sections">
          <div className="profile-facts">{[['Tuổi',selected.profile.age],['Gia tộc',selected.profile.clan],['Tước vị / Chức vụ',selected.profile.rank],['Dòng dõi ma linh',selected.profile.demon_lineage],['Dòng dõi thiên linh',selected.profile.celestial_lineage]].filter(x=>x[1]).map(([k,v])=><div className="profile-fact" key={k}><small>{k}</small><b>{v}</b></div>)}</div>
          {selected.profile.appearance&&<section className="profile-block"><h4>Ngoại hình</h4><p>{selected.profile.appearance}</p></section>}
          {selected.profile.personality&&<section className="profile-block"><h4>Tính cách</h4><p>{selected.profile.personality}</p></section>}
          {selected.profile.biography&&<section className="profile-block"><h4>Tiểu sử</h4><p>{selected.profile.biography}</p></section>}
          {!!selected.profile.relationships?.length&&<section className="profile-block"><h4>Quan hệ nhân vật</h4>{selected.profile.relationships.map((r,i)=><div className="relation-row" key={i}><b>{r.name}</b><span>{r.relation}</span>{r.description&&<p>{r.description}</p>}</div>)}</section>}
          {!!selected.profile.powers?.length&&<section className="profile-block"><h4>Sức mạnh & năng lực</h4>{selected.profile.powers.map((p,i)=><div className="relation-row" key={i}><b>{p.name}</b>{p.description&&<p>{p.description}</p>}</div>)}</section>}
        </div>}<div className="detail-meta"><span>Được lưu trong {active.label}</span><span>{selected.canon_status||'Tư liệu'}</span></div>{section!=='origins'&&<div className="comments"><h3><MessageCircle size={17}/> Bình luận</h3>{comments.map(c=><div className="comment" key={c.id}>{c.body}</div>)}{session?<form onSubmit={addComment} className="comment-form"><input value={comment} onChange={e=>setComment(e.target.value)} placeholder="Viết bình luận..." maxLength={5000}/><button className="primary-btn" type="submit">Gửi</button></form>:<p className="muted">Đăng nhập để tham gia bình luận.</p>}</div>}</>:<div className="detail-empty"><Sparkles size={28}/><h3>Chọn một mục để khám phá</h3><p>Hồ sơ và ghi chép chi tiết sẽ được hiển thị tại đây.</p></div>}</section></div>
</>}
      <footer><span>© 2026 Tiểu Hotaru · Devil’s Joy</span><span>Crafted as a home for stories</span></footer>
    </main>
    {authOpen&&<div className="modal-backdrop" onClick={()=>setAuthOpen(false)}><form className="modal" onSubmit={authenticate} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setAuthOpen(false)}>×</button><span className="eyebrow">WELCOME TO TIEDOT</span><h2>{authMode==='in'?'Đăng nhập':'Tạo tài khoản'}</h2><label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Mật khẩu<input type="password" minLength="8" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary-btn full" disabled={busy}>{busy?'Đang xử lý...':authMode==='in'?'Đăng nhập':'Đăng ký'}</button><button type="button" className="text-btn switch" onClick={()=>setAuthMode(authMode==='in'?'up':'in')}>{authMode==='in'?'Chưa có tài khoản? Đăng ký':'Đã có tài khoản? Đăng nhập'}</button></form></div>}
    {editor&&<div className="modal-backdrop"><form className="modal editor-modal" onSubmit={saveItem}><button type="button" className="modal-close" onClick={()=>setEditor(false)}>×</button><span className="eyebrow">OWNER WORKSPACE</span><h2>{draft.id?'Chỉnh sửa hồ sơ':'Tạo mục mới'}</h2>{(fields[active.table]||[]).map(f=><label key={f.key}>{f.label}{f.key==='content'?<textarea rows="7" value={draft[f.key]||''} onChange={e=>setDraft({...draft,[f.key]:e.target.value})}/>:<input required={f.required} value={draft[f.key]||''} onChange={e=>setDraft({...draft,[f.key]:e.target.value})}/>}</label>)}
      {section==='locations'&&<div className="character-editor"><div className="form-divider">THUỘC THẾ GIỚI / XUẤT THÂN</div><label>Địa điểm thuộc<select value={draft.origin_id||''} onChange={e=>setDraft({...draft,origin_id:e.target.value||null})}><option value="">Chưa gắn với nhóm xuất thân</option>{origins.filter(o=>['realm','universe'].includes(o.category)).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select><small className="field-hint">Ví dụ: Ekorei thuộc Ma giới. Sau này có thể thêm các địa điểm thuộc Thiên giới.</small></label><div className="form-divider">ĐỊA CHÍ ĐỊA ĐIỂM</div><label>Khí hậu<textarea rows="2" value={locationExtra.climate} onChange={e=>setLocationExtra({...locationExtra,climate:e.target.value})} placeholder="Đặc điểm thời tiết, mùa, nhiệt độ..."/></label><label>Địa hình<textarea rows="2" value={locationExtra.terrain} onChange={e=>setLocationExtra({...locationExtra,terrain:e.target.value})} placeholder="Núi, rừng, biển, đồng bằng..."/></label><label>Kiến trúc<textarea rows="3" value={locationExtra.architecture} onChange={e=>setLocationExtra({...locationExtra,architecture:e.target.value})} placeholder="Phong cách xây dựng, vật liệu, bố cục đô thị..."/></label><label>Địa danh / công trình nổi bật<textarea rows="3" value={locationExtra.landmarks} onChange={e=>setLocationExtra({...locationExtra,landmarks:e.target.value})} placeholder="Cung điện, thành phố, di tích..."/></label><label>Văn hóa & cư dân<textarea rows="3" value={locationExtra.culture} onChange={e=>setLocationExtra({...locationExtra,culture:e.target.value})} placeholder="Phong tục, ngôn ngữ, cộng đồng..."/></label><label>Lịch sử<textarea rows="4" value={locationExtra.history} onChange={e=>setLocationExtra({...locationExtra,history:e.target.value})} placeholder="Những cột mốc lịch sử của vùng đất..."/></label></div>}
      {section==='origins'&&<div className="character-editor"><div className="form-divider">NHÓM XUẤT THÂN</div><label>Phân loại<select value={draft.category||'other'} onChange={e=>setDraft({...draft,category:e.target.value})}><option value="universe">Vũ trụ / Thế giới</option><option value="royal_family">Hoàng gia / Gia tộc</option><option value="realm">Cõi / Giới</option><option value="organization">Tổ chức</option><option value="other">Khác</option></select></label><label>Nhóm cha (không bắt buộc)<select value={draft.parent_id||''} onChange={e=>setDraft({...draft,parent_id:e.target.value||null})}><option value="">Không có</option>{origins.filter(o=>o.id!==draft.id).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label></div>}
      {section==='characters'&&<div className="character-editor">
        <div className="form-divider">THẺ NHÂN VẬT</div>
        <div className="avatar-uploader">
          {avatarPreview?<img src={avatarPreview} alt="Xem trước thẻ nhân vật"/>:<div className="avatar-placeholder"><ImagePlus size={28}/><span>Chưa có ảnh thẻ</span></div>}
          <div className="avatar-upload-copy"><b>Ảnh đại diện / thẻ nhân vật</b><small>Ảnh sẽ hiển thị trong danh sách và đầu hồ sơ. PNG, JPG, WEBP hoặc GIF · tối đa 8 MB.</small>
          <label className="upload-trigger">Chọn ảnh<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>8*1024*1024){setNotice('Ảnh vượt quá giới hạn 8 MB.');e.target.value='';return;}if(!file.type.startsWith('image/')){setNotice('Vui lòng chọn tệp hình ảnh.');e.target.value='';return;}setAvatarFile(file);setAvatarPreview(URL.createObjectURL(file));}}/></label>
          {avatarPreview&&<button type="button" className="text-btn danger-text" onClick={()=>{setAvatarFile(null);setAvatarPreview('');setDraft({...draft,avatar_url:null});}}>Bỏ ảnh</button>}
          </div>
        </div>
        <div className="form-divider">THÔNG TIN NHÂN VẬT</div>
        <label>Nơi xuất thân<select value={draft.origin_id||''} onChange={e=>setDraft({...draft,origin_id:e.target.value||null,location_id:null})}><option value="">Chưa phân nhóm</option>{origins.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select><small className="field-hint">Chưa có nhóm phù hợp? Tạo nhóm trong mục “Xuất thân” trước nhé.</small></label>
        <label>Địa điểm xuất thân<select value={draft.location_id||''} onChange={e=>setDraft({...draft,location_id:e.target.value||null})} disabled={!draft.origin_id}><option value="">Chưa xác định địa điểm</option>{locations.filter(l=>l.origin_id===draft.origin_id).map(l=><option key={l.id} value={l.id}>{l.name}{l.region?' — '+l.region:''}</option>)}</select><small className="field-hint">Danh sách chỉ hiển thị địa điểm thuộc nhóm xuất thân đã chọn.</small></label>
        <div className="form-two"><label>Tuổi<input value={characterExtra.age} onChange={e=>setCharacterExtra({...characterExtra,age:e.target.value})} placeholder="Ví dụ: 12 tuổi"/></label><label>Gia tộc<input value={characterExtra.clan} onChange={e=>setCharacterExtra({...characterExtra,clan:e.target.value})} placeholder="Tên gia tộc"/></label></div>
        <label>Tước vị / Chức vụ<input value={characterExtra.rank} onChange={e=>setCharacterExtra({...characterExtra,rank:e.target.value})} placeholder="Ví dụ: Hoàng đế phương Tây"/></label>
        <label>Dòng dõi ma linh<input value={characterExtra.demon_lineage} onChange={e=>setCharacterExtra({...characterExtra,demon_lineage:e.target.value})} placeholder="Để trống nếu không áp dụng"/></label>
        <label>Dòng dõi thiên linh<input value={characterExtra.celestial_lineage} onChange={e=>setCharacterExtra({...characterExtra,celestial_lineage:e.target.value})} placeholder="Để trống nếu không áp dụng"/></label>
        <label>Ngoại hình<textarea rows="3" value={characterExtra.appearance} onChange={e=>setCharacterExtra({...characterExtra,appearance:e.target.value})}/></label>
        <label>Tính cách<textarea rows="3" value={characterExtra.personality} onChange={e=>setCharacterExtra({...characterExtra,personality:e.target.value})}/></label>
        <label>Tiểu sử<textarea rows="5" value={characterExtra.biography} onChange={e=>setCharacterExtra({...characterExtra,biography:e.target.value})}/></label>
        <div className="repeat-heading"><b>Quan hệ với nhân vật khác</b><button type="button" className="text-btn" onClick={()=>setCharacterExtra({...characterExtra,relationships:[...characterExtra.relationships,{name:'',relation:'',description:''}]})}>＋ Thêm quan hệ</button></div>
        {characterExtra.relationships.map((r,i)=><div className="repeat-card" key={i}><div className="repeat-heading"><small>Quan hệ {i+1}</small><button type="button" className="text-btn danger-text" onClick={()=>setCharacterExtra({...characterExtra,relationships:characterExtra.relationships.filter((_,j)=>j!==i)})}>Xóa</button></div><label>Tên nhân vật<input value={r.name||''} onChange={e=>setCharacterExtra({...characterExtra,relationships:characterExtra.relationships.map((x,j)=>j===i?{...x,name:e.target.value}:x)})}/></label><label>Mối quan hệ<input value={r.relation||''} onChange={e=>setCharacterExtra({...characterExtra,relationships:characterExtra.relationships.map((x,j)=>j===i?{...x,relation:e.target.value}:x)})} placeholder="Ví dụ: Mẹ, anh trai, đối thủ..."/></label><label>Chi tiết<textarea rows="2" value={r.description||''} onChange={e=>setCharacterExtra({...characterExtra,relationships:characterExtra.relationships.map((x,j)=>j===i?{...x,description:e.target.value}:x)})}/></label></div>)}
        <div className="repeat-heading"><b>Sức mạnh & năng lực</b><button type="button" className="text-btn" onClick={()=>setCharacterExtra({...characterExtra,powers:[...characterExtra.powers,{name:'',description:''}]})}>＋ Thêm năng lực</button></div>
        {characterExtra.powers.map((p,i)=><div className="repeat-card" key={i}><div className="repeat-heading"><small>Năng lực {i+1}</small><button type="button" className="text-btn danger-text" onClick={()=>setCharacterExtra({...characterExtra,powers:characterExtra.powers.filter((_,j)=>j!==i)})}>Xóa</button></div><label>Tên năng lực<input value={p.name||''} onChange={e=>setCharacterExtra({...characterExtra,powers:characterExtra.powers.map((x,j)=>j===i?{...x,name:e.target.value}:x)})}/></label><label>Mô tả<textarea rows="2" value={p.description||''} onChange={e=>setCharacterExtra({...characterExtra,powers:characterExtra.powers.map((x,j)=>j===i?{...x,description:e.target.value}:x)})}/></label></div>)}
      </div>}<button className="primary-btn full" disabled={busy}>{busy?'Đang lưu...':'Lưu hồ sơ'}</button></form></div>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);