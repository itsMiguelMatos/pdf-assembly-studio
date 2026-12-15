// File signatures, local conversion, and preview helpers. No document network requests.
export function detectFormat(bytes) {
  const marker=[37,80,68,70,45]; // %PDF-
  for(let i=0;i<=Math.min(bytes.length-5,1024);i++){
    if(marker.every((v,j)=>bytes[i+j]===v))return {kind:"pdf",offset:i};
  }
  if(bytes[0]===80&&bytes[1]===75&&bytes[2]===3&&bytes[3]===4)return {kind:"zip"};
  if(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10)return {kind:"png"};
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return {kind:"jpg"};
  if(bytes[0]===208&&bytes[1]===207&&bytes[2]===17&&bytes[3]===224)return {kind:"ole"};
  return {kind:"unknown"};
}

export async function imageToPdf(bytes,kind) {
  const {PDFDocument}=window.PDFLib;
  const out=await PDFDocument.create();
  const img=await (kind==="png"?out.embedPng(bytes):out.embedJpg(bytes));
  if(!img.width||!img.height||img.width*img.height>50000000)throw Error("Imagem muito grande ou inválida.");
  const portrait=img.height>=img.width;
  const size=portrait?[595.28,841.89]:[841.89,595.28];
  const page=out.addPage(size);
  const factor=Math.min((size[0]-48)/img.width,(size[1]-48)/img.height);
  const w=img.width*factor,h=img.height*factor;
  page.drawImage(img,{x:(size[0]-w)/2,y:(size[1]-h)/2,width:w,height:h});
  return out.save();
}

// Word files are reconstructed in A4, not rendered by the Word layout engine.
// Only allowlisted text and embedded PNG/JPEG images enter the PDF. The converted
// HTML is parsed into an inert template and is NEVER inserted into the live DOM.
export async function docxToPdf(bytes) {
  if(!window.mammoth)throw Error("Conversor Word indisponível. Recarregue a página com internet.");
  const {PDFDocument,StandardFonts,rgb}=window.PDFLib;
  const result=await window.mammoth.convertToHtml(
    {arrayBuffer:bytes.slice().buffer},
    {externalFileAccess:false,includeEmbeddedStyleMap:false,
     convertImage:window.mammoth.images.imgElement(async image=>{
       if(!["image/png","image/jpeg"].includes(image.contentType))return {src:""};
       return {src:"data:"+image.contentType+";base64,"+await image.read("base64")};
     })}
  );
  const template=document.createElement("template");
  template.innerHTML=result.value;
  const out=await PDFDocument.create();
  const regular=await out.embedFont(StandardFonts.Helvetica);
  const bold=await out.embedFont(StandardFonts.HelveticaBold);
  const italic=await out.embedFont(StandardFonts.HelveticaOblique);
  const W=595.28,H=841.89,M=52,usable=W-2*M;
  let page,y,substitutions=0,unsupportedImages=0,contentCount=0;
  const newPage=()=>{if(out.getPageCount()>=1000)throw Error("Documento excede 1000 páginas.");page=out.addPage([W,H]);y=H-M;};
  newPage();
  const clean=(str,font)=>Array.from(str.normalize("NFC").replace(/\u00a0/g," ").replace(/\t/g,"    ")).map(ch=>{
    if(ch==="\n")return ch;
    if(/[\u0000-\u001f\u007f]/.test(ch))return "";
    try{font.encodeText(ch);return ch;}catch{substitutions++;return "?";}
  }).join("");
  const lines=(str,font,size,width)=>{
    const result=[];
    for(const paragraph of str.split("\n")){
      let line="";
      for(const word of paragraph.split(/\s+/)){
        if(!word)continue;
        const next=line?line+" "+word:word;
        if(font.widthOfTextAtSize(next,size)<=width){line=next;continue;}
        if(line){result.push(line);line="";}
        for(const ch of word){
          if(line&&font.widthOfTextAtSize(line+ch,size)>width){result.push(line);line="";}
          line+=ch;
        }
      }
      result.push(line);
    }
    return result;
  };
  function write(str,{font=regular,size=11,indent=0,gap=7}={}){
    if(!str.trim())return;
    contentCount++;
    for(const line of lines(clean(str,font),font,size,usable-indent)){
      if(y-size<M)newPage();
      if(line)page.drawText(line,{x:M+indent,y:y-size,font,size,color:rgb(.10,.13,.12)});
      y-=size*1.42;
    }
    y-=gap;
  }
  const allowedImage=/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/;
  async function drawEmbedded(el){
    const match=(el.getAttribute("src")||"").match(allowedImage);
    if(!match){unsupportedImages++;return;}
    try{
      const img=await (match[1]==="png"?out.embedPng(match[2]):out.embedJpg(match[2]));
      if(img.width*img.height>50000000)throw Error("image limit");
      const scale=Math.min(usable/img.width,(H-2*M)/img.height,1);
      const w=img.width*scale,h=img.height*scale;
      if(y-h<M)newPage();
      page.drawImage(img,{x:M,y:y-h,width:w,height:h});
      y-=h+8;contentCount++;
    }catch{unsupportedImages++;write("[Imagem não convertida]",{font:italic,size:10});}
  }
  const tags=new Set(["P","H1","H2","H3","H4","H5","H6","LI","TR","BLOCKQUOTE","PRE"]);
  const ignore=new Set(["SCRIPT","STYLE","IFRAME","OBJECT","EMBED","LINK","META","SVG","MATH","FORM","INPUT"]);
  function visibleText(node){
    if(node.nodeType===3)return node.nodeValue||"";
    if(node.nodeType!==1||ignore.has(node.tagName)||node.tagName==="IMG")return "";
    if(node.tagName==="BR")return "\n";
    return Array.from(node.childNodes).map(visibleText).join("");
  }
  async function visit(node,depth=0){
    if(depth>80)throw Error("Estrutura DOCX complexa demais.");
    if(node.nodeType===3){if(node.nodeValue.trim())write(node.nodeValue);return;}
    if(node.nodeType!==1&&node.nodeType!==11)return;
    if(ignore.has(node.tagName))return;
    if(node.tagName==="IMG"){await drawEmbedded(node);return;}
    if(tags.has(node.tagName)){
      const heading=/^H[1-6]$/.test(node.tagName);
      if(node.tagName==="TR"){
        write(Array.from(node.children).filter(c=>["TD","TH"].includes(c.tagName)).map(visibleText).join("  |  "),{size:10});
      }else{
        const str=visibleText(node);
        const prefix=node.tagName==="LI"?"• ":"";
        const emph=node.children.length===1&&["STRONG","B","EM","I"].includes(node.children[0].tagName);
        const font=heading?bold:emph?(["STRONG","B"].includes(node.children[0].tagName)?bold:italic):regular;
        write(prefix+str,{font,size:heading?(node.tagName==="H1"?18:14):11,indent:node.tagName==="LI"?14:0});
      }
      for(const img of node.querySelectorAll("img"))await drawEmbedded(img);
      return;
    }
    for(const child of node.childNodes)await visit(child,depth+1);
  }
  await visit(template.content);
  template.innerHTML="";
  if(!contentCount)throw Error("DOCX sem conteúdo de texto ou imagem compatível.");
  out.setCreator("Folio");
  return {bytes:await out.save(),notice:"DOCX convertido para A4; layout do Word pode mudar."+ (substitutions?" "+substitutions+" caractere(s) incompatível(is) substituído(s).":"")+(unsupportedImages?" "+unsupportedImages+" imagem(ns) não convertida(s).":"")};
}
