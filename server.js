const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");

const app = express();
const server = http.createServer(app);

const io = new Server(server,{
  cors:{origin:"*"},
  pingTimeout:60000,
  pingInterval:25000,
  maxHttpBufferSize:1e7
});

let overlaySettings={
fontSize:18,
bubbleRadius:20,
width:35,
opacity:0.75,
imageSize:180,
avatarSize:40
};

let messages=[];
let selfieWallEnabled=false;

const typingUsers={};
const userLastMessage={};
const userLastReaction={};

const uploadDir=path.join(__dirname,"public/uploads");
const stickerDir = path.join(__dirname,"public/stickers");

if(!fs.existsSync(stickerDir)){
fs.mkdirSync(stickerDir,{recursive:true});
}

if(!fs.existsSync(uploadDir)){
fs.mkdirSync(uploadDir,{recursive:true});
}

app.use(express.static(path.join(__dirname,"public")));
app.use("/uploads",express.static(uploadDir));

app.get("/",(req,res)=>{
res.sendFile(path.join(__dirname,"public/chat.html"));
});
app.get("/control",(req,res)=>{
res.sendFile(path.join(__dirname,"public/control.html"));
});

app.get("/overlay",(req,res)=>{
res.sendFile(path.join(__dirname,"public/overlay.html"));
});
app.get("/stickers",(req,res)=>{

fs.readdir(stickerDir,(err,files)=>{

if(err){
return res.json([]);
}

const stickers = files.filter(file=>
file.endsWith(".png") ||
file.endsWith(".jpg") ||
file.endsWith(".jpeg") ||
file.endsWith(".gif") ||
file.endsWith(".webp")
);

res.json(stickers);

});

});

const storage=multer.diskStorage({
destination:(req,file,cb)=>cb(null,uploadDir),
filename:(req,file,cb)=>cb(null,uuidv4()+path.extname(file.originalname))
});

const upload=multer({
storage,
limits:{fileSize:5*1024*1024}
});

app.post("/upload",upload.single("image"),(req,res)=>{

if(!req.file){
return res.status(400).json({error:"No file"});
}

res.json({
imageUrl:"/uploads/"+req.file.filename
});

});

io.on("connection",(socket)=>{

console.log("User connected:",socket.id);

socket.emit("message history",messages);
socket.emit("settings update",overlaySettings);
socket.emit("selfie wall",selfieWallEnabled?"on":"off");

socket.on("chat message",(data)=>{

const now=Date.now();

if(userLastMessage[socket.id] && now-userLastMessage[socket.id]<800){
return;
}

userLastMessage[socket.id]=now;

messages.push(data);

if(messages.length>150){
messages.shift();
}

io.emit("chat message",data);

});

socket.on("typing",(name)=>{

typingUsers[socket.id]=name;

io.emit("typing users",Object.values(typingUsers));

});

socket.on("stop typing",()=>{

delete typingUsers[socket.id];

io.emit("typing users",Object.values(typingUsers));

});

socket.on("reaction",(emoji)=>{

const now=Date.now();

if(userLastReaction[socket.id] && now-userLastReaction[socket.id]<400){
return;
}

userLastReaction[socket.id]=now;

io.emit("reaction",emoji);

});

socket.on("spotlight singer",(name)=>io.emit("spotlight singer",name));
socket.on("spotlight timed",(data)=>io.emit("spotlight timed",data));
socket.on("clear spotlight",()=>io.emit("clear spotlight"));

socket.on("pin message",(msg)=>{
if(msg) io.emit("pin message",msg);
});

socket.on("clear pin",()=>io.emit("clear pin"));

socket.on("emoji storm",(emoji)=>{

for(let i=0;i<20;i++){
setTimeout(()=>{
io.emit("reaction",emoji);
},i*120);
}

});

socket.on("selfie wall",(state)=>{
selfieWallEnabled=state==="on";
io.emit("selfie wall",state);
});

socket.on("overlay layout",(layout)=>{
io.emit("overlay layout",layout);
});

socket.on("toggle qr",()=>io.emit("toggle qr"));

socket.on("settings update",(settings)=>{

overlaySettings={
fontSize:Number(settings.fontSize),
bubbleRadius:Number(settings.bubbleRadius),
width:Number(settings.width),
opacity:Number(settings.opacity),
imageSize:Number(settings.imageSize),
avatarSize:Number(settings.avatarSize || 40),
overlayAvatarSize:Number(settings.overlayAvatarSize || 40)
};

io.emit("settings update",overlaySettings);

});

socket.on("clear chat",()=>{
messages=[];
io.emit("clear chat");
});

socket.on("disconnect",()=>{

delete typingUsers[socket.id];
delete userLastMessage[socket.id];
delete userLastReaction[socket.id];

io.emit("typing users",Object.values(typingUsers));

console.log("User disconnected:",socket.id);

});

});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log("🎤 Karaoke server running on port " + PORT);
});