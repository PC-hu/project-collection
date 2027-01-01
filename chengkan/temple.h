// The roof is a timber deck carrying independent troughs and convex cover tiles.
// Their rounded leading lips, staggered laps and gable coping are modeled.
float roofY(float e,float rise,float t,float w,float x){
 float b=mx(0.f,1-absf(t));
 float side=smooth(w*.36f,w*.5f,absf(x));
 return e+rise*(.69f*b+.31f*b*b)+side*side*(.08f+.20f*absf(t));
}
void chinaTile(V p,V along,float w,int n,bool convex,u32 colour,float lip){
 reserve();int first=g.nv;
 // Three cross sections. The little rounded return at the bottom is exposed.
 for(int i=0;i<=n;i++){
  float theta=(i/(float)n-.5f)*PI;
  float u=convex?sinf(theta):(2.f*i/n-1);
  float y=(convex?.88f*cosf(theta):.29f*(u*u-1))*w;
  V a=p+V{w*u,y,0};
  vertex(a+along);vertex(a+Y*.014f);vertex(a-along*.036f-Y*lip);
  if(i){int k=first+3*i;
   q(k-3,k-2,k+1,k,colour);q(k-2,k-1,k+2,k+1,tint(colour,1.22f));}
 }
}
void ridged(float w,float d,float e,float rise,int detail){
 float h=d*.5f;
 // Main loft has a tighter pitch of tiles and full round eave stops.
 int nn=(int)(w/(detail==2?.193f:.226f)), rows=(int)(h/(detail==2?.194f:.25f));
 float width=w/nn,step=h/rows;
 for(int side=-1;side<=1;side+=2){
  for(int i=0;i<nn;i++){
   float x=-w*.5f+i*width,u=x+width*.5f;
   if((i%9)==0)flush();
   float top=roofY(e,rise,side,w,x);
   for(int j=0;j<rows;j++){
    float t=1.f-j/(float)rows;
    float next=roofY(e,rise,t-1.f/rows,w,x),z=t*side*h;
    V p{x,top+.065f,z},along{0,next-top,-side*step};
    chinaTile(p,along,width*.305f,detail==2?9:6,true,vary(0x04454b4b,.15f),.012f);
    p.x=u;p.y=roofY(e,rise,t,w,u)+.056f;
    chinaTile(p,along,width*.497f,detail==2?6:3,false,vary(0x04373939),.016f);
    top=next;
   }
   V a{x,roofY(e,rise,1,w,x)+.061f,h*side};
   pole(a-Z*(.03f*side),a+Z*(.039f*side),width*.32f,width*.335f,cap,detail==2?14:9);
   if(detail==2){
    pole(a+Z*(.039f*side),a+Z*(.05f*side),width*.22f,width*.21f,slate,12);
    for(int k=0;k<5;k++){
     V t=a+V{.022f*cosf(k*TAU/5),.022f*sinf(k*TAU/5),.052f*side};
     pole(t,t+Z*(.011f*side),.011f,.007f,granite,5,false);
    }
   }
  }
 }
}
void roof(float w,float d,float e,float rise,int detail=0){
 float a=w*.5f,b=d*.5f;int nx=detail?18:9,nz=detail?6:3;
 // Under-eave planking and scalloped fascia.
 for(int s=-1;s<=1;s+=2){
  for(int i=0;i<nx;i++){
   float x0=w*i/nx-a,x1=w*(i+1)/nx-a;
   for(int j=0;j<nz;j++){
    float t=(float)j/nz,l=(j+1.f)/nz;
    V p{x0,roofY(e,rise,t,w,x0),b*t*s},r{x1,roofY(e,rise,t,w,x1),b*t*s},
      u{x1,roofY(e,rise,l,w,x1),b*l*s},v{x0,roofY(e,rise,l,w,x0),b*l*s};
    panel(p,r,u,v,0x0e383e40);
    if(j==nz-1)beam(u-Y*.071f,v-Y*.071f,.14f,.16f,dark);
    if(i==0)beam(p,v,.18f,.17f,cap);
    if(i==nx-1)beam(r,u,.18f,.17f,cap);
   }
  }
  if(detail){
   int num=(int)(w/.217f);
   for(int i=0;i<num;i++){
    float x=-a+(i+.5f)*w/num;
    for(int j=0;j<3;j++){
     float t=j/3.f,l=(j+1)/3.f;
     V p{x,roofY(e,rise,t,w,x)-.1f,t*b*s},q{x,roofY(e,rise,l,w,x)-.1f,l*b*s};
     pole(p,q,.071f,.071f,vary(wood),7,j==2);
    }
   }
   for(int j=0;j<4;j++){
    float t=.18f+j*.23f;pole({-a,roofY(e,rise,t,w,0)-.26f,b*t*s},{a,roofY(e,rise,t,w,0)-.26f,b*t*s},.143f,.143f,wood,12);
   }
  }
 }
 box(0,e+rise+.12f,0,w+.36f,.31f,.32f,slate);
 box(0,e+rise+.309f,0,w+.46f,.085f,.40f,cap);
 for(int s=-1;s<=1;s+=2){
  V p{s*(a-.48f),e+rise+.304f,0};
  for(int i=0;i<5;i++){V q=p+V{s*(.19f-.026f*i),.027f+.04f*i,0};
   beam(p,q,.30f-.04f*i,.14f-.019f*i,slate);p=q;}
 }
 if(detail){int prev=lod;section(role,1);ridged(w,d,e,rise,detail);section(role,prev);}
}
void stairs(float x,float z,float base,float w,float rise,int n,float deep,u32 col,bool walls=true){
 float dz=deep/n;
 for(int i=0;i<n;i++){
  float h=rise*(i+1)/n;
  box(x,base+h*.5f,z+(i+.5f)*dz,w,h,dz,vary(col,.07f));
  box(x,base+h-.025f,z+i*dz,w+.045f,.05f,.058f,tint(col,1.16f));
 }
 if(walls)for(int s=-1;s<=1;s+=2){
  float u=x+s*(w*.5f+.10f);
  solid({u-.115f,base,z},{u-.115f,base+.49f,z},{u-.115f,base+rise+.555f,z+deep},{u-.115f,base,z+deep},X*.23f,grey);
  beam({u,base+.5f,z},{u,base+rise+.57f,z+deep},.262f,.11f,stone);
  box(u,base+.35f,z,.27f,.7f,.28f,stone);bulb({u,base+.72f,z},.15f,.115f,.15f,stone);
  block(u,z+deep*.5f,.25f,deep);
 }
}
void railing(float a,float b,float h,float z){
 int n=(int)((b-a)/1.63f)+1;
 box((a+b)*.5f,h+.13f,z,b-a,.23f,.24f,granite);
 block((a+b)*.5f,z,b-a,.22f);
 for(int i=0;i<=n;i++){
  float x=mix(a,b,(float)i/n),w=(b-a)/n;
  box(x,h+.49f,z,.20f,.98f,.22f,stone);
  box(x,h+.953f,z,.226f,.074f,.246f,granite);
  if(i==n)break;
  box(x+w*.5f,h+.55f,z,w-.15f,.585f,.14f,vary(stone,.06f));
  box(x+w*.5f,h+.85f,z,w,.09f,.20f,granite);
  // Paired raised lozenges carved in the balustrade.
  for(int k=0;k<3;k++){
   V o{x+.1f+(k+.5f)*(w-.2f)/3,h+.555f,z-.076f};
   float r=(w-.2f)/6;
   for(int s=0;s<4;s++){
    V p=o+V{cosf(s*PI/2)*r,.233f*sinf(s*PI/2),0},q=o+V{cosf((s+1)*PI/2)*r,.233f*sinf((s+1)*PI/2),0};
    pole(p,q,.021f,.021f,granite,6,false);
   }
   bulb(o,.061f,.078f,.023f,grey,8,4);
  }
 }
}
void latticePanel(float x,float mid,float z,float w,float h,int fine,u32 col=wood){
 box(x,mid,z,w,h,.074f,black);
 for(int s=-1;s<=1;s+=2){
  box(x+s*(w*.5f-.055f),mid,z-.066f,.11f,h,.114f,col);
  box(x,mid+s*(h*.5f-.06f),z-.065f,w,.12f,.116f,col);
 }
 int n=mx(2,(int)(w/(fine?.127f:.16f))),m=mx(2,(int)(h/(fine?.14f:.34f)));
 for(int j=1;j<n;j++)box(x+w*(j/(float)n-.5f),mid,z-.061f,.031f,h-.22f,.064f,col);
 for(int j=1;j<m;j++)box(x,mid+h*(j/(float)m-.5f),z-.047f,w-.2f,.032f,.04f,col);
}
void plank(float x,float h,float z,float w,float height,u32 col=wood){
 box(x,h+height*.5f,z,w,height,.104f,dark);int n=mx(1,(int)(w/.265f));
 for(int i=0;i<n;i++)box(x+((i+.5f)/n-.5f)*w,h+height*.5f,z-.066f,w/n-.009f,height,.046f,vary(col));
 for(int s=-1;s<=1;s+=2)box(x,h+height*(.5f+s*.37f),z-.116f,w,.12f,.08f,dark);
}
void column(float x,float z,float base,float height,int kind=0){
 float r=kind==2?.255f:.203f;
 block(x,z,r*2,r*2);
 box(x,base+.08f,z,r*2.77f,.16f,r*2.77f,stone);
 cyl(x,base+.16f,z,r*1.29f,.12f,granite,16);
 pole({x,base+.28f,z},{x,base+.44f,z},r*1.27f,r*1.05f,stone,16);
 if(kind==1)box(x,base+.22f+height*.5f,z,.355f,height-.44f,.355f,granite);
 else{
  u32 c=vary(kind==2?0x027c5842:0x02623b27);
  pole({x,base+.44f,z},{x,base+height*.42f,z},r,r*1.075f,c,20,false);
  pole({x,base+height*.42f,z},{x,base+height,z},r*1.075f,r*.92f,c,20,false);
 }
 for(int i=0;i<3;i++)box(x,base+height-.21f+i*.09f,z,r*(2.1f+i*.32f),.09f,r*(2.1f+i*.32f),i==1?lightwood:wood);
}
void bracket(float x,float h,float z,float sc,int style){
 // Rising dou blocks, horizontal gong arms and two diagonal outriggers.
 for(int k=0;k<3;k++){
  float y=h+k*.236f*sc,b=(.30f+k*.195f)*sc,off=z-k*.155f*sc;
  box(x,y,off,.30f*sc,.18f*sc,.34f*sc,k==0?lightwood:wood);
  for(int dir=-1;dir<=1;dir+=2){
   V a{x,y+.10f*sc,off},r{dir*b,.117f*sc,0};
   beam(a,a+r,.176f*sc,.135f*sc,vary(wood));
   beam(a,a+V{r.x*.68f,r.y,-b*.73f},.159f*sc,.143f*sc,vary(lightwood,.16f));
   box(x+dir*b,y+.247f*sc,off,.213f*sc,.115f*sc,.22f*sc,wood);
   if(style)box(x+dir*b,y+.312f*sc,off,.237f*sc,.03f*sc,.25f*sc,k==1?green:lightwood);
  }
  beam({x,y+.11f*sc,off+.25f*sc},{x,y+.20f*sc,off-b},.18f*sc,.155f*sc,wood);
 }
}
void scroll(V center,float r,int dir,u32 col){
 V p=center+X*(r*dir);
 for(int j=1;j<=17;j++){
  float t=j/17.f,ang=t*8.8f;
  V b=center+V{cosf(ang)*dir,sinf(ang),0}*(r*(1-.85f*t));
  pole(p,b,r*(.145f-.055f*t),r*(.14f-.055f*t),col,6,false);p=b;
 }
}
void moonBeam(float left,float right,float y,float z,bool ornate){
 float span=right-left;
 for(int i=0;i<10;i++){
  float a=i/10.f,b=(i+1)/10.f,x=left+span*a,u=left+span*b;
  float ha=y+.185f*sinf(PI*a),hb=y+.185f*sinf(PI*b);
  // Cut a cambered bottom and top on the yueliang.
  solid({x,ha-.206f,z-.18f},{u,hb-.206f,z-.18f},{u,hb+.257f,z-.18f},{x,ha+.257f,z-.18f},Z*.36f,0x0293674b);
  if(ornate)beam({x,ha-.13f,z-.187f},{u,hb-.13f,z-.187f},.016f,.023f,0x0bbb9258);
 }
 for(int d=-1;d<=1;d+=2){
  float x=d==1?left:right;
  beam({x,y-.59f,z},{x+d*.59f,y-.115f,z},.235f,.22f,wood);
  if(ornate){
   scroll({x+d*.345f,y-.361f,z-.175f},.148f,d,lightwood);
   scroll({x+d*.594f,y-.215f,z-.165f},.087f,-d,0x02ae8155);
   scroll({x+d*.71f,y+.476f,z-.13f},.112f,d,lightwood);
  }
 }
}
void tablet(float x,float y,float z,float w,float h,int id){
 box(x,y,z,w+.14f,h+.16f,.115f,dark);box(x,y,z-.068f,w+.04f,h+.05f,.046f,gold);
 // World-aligned procedural calligraphy atlas. Each plaque has a separate id.
 panel({x-w/2,y-h/2,z-.095f},{x+w/2,y-h/2,z-.095f},{x+w/2,y+h/2,z-.095f},{x-w/2,y+h/2,z-.095f},(SIGN<<24)|id);
}

// The western front is at Z = 0, with Baolun at the east end.
// Asymmetric annexes and dimensions beyond the cropped plate are estimates.
constexpr float TX=-46.f, hallBase=2.22f;
void horseWall(float x,float z,float length,float low,float high,int levels,float thickness=.34f){
 for(int i=0;i<2*levels-1;i++){
  int tier=mn(i,2*levels-2-i);float w=length/(2*levels-1);
  float a=z-length/2+i*w,h=mix(low,high,tier/(float)(levels-1));
  box(x,h/2,a+w/2,thickness,h,w+.002f,wall);
  box(x,h+.064f,a+w*.5f,thickness+.105f,.17f,w+.22f,slate);
  box(x,h+.203f,a+w*.5f,thickness+.224f,.128f,w+.36f,cap);
  for(int s=-1;s<=1;s+=2){
   if((i<levels-1&&s==1)||(i>=levels&&s==-1))continue;
   float u=a+w*.5f+s*(w*.5f+.15f);
   box(x,h+.285f,u,.23f,.24f,.214f,slate);
   beam({x,h+.27f,u-.2f*s},{x,h+.51f,u+.16f*s},.2f,.155f,slate);
  }
 }
 block(x,z,thickness,length);
}
void baolun(){
 section(1);const float xs[]={-18.5f,-16,-12.55f,-9.1f,-5.8f,-2.28f,2.28f,5.8f,9.1f,12.55f,16,18.5f};
 const float deck=hallBase;
 box(0,(deck+.66f)/2,68.45f,37.6f,deck-.66f,16.9f,0x098b8779);
 box(0,deck-.112f,68.45f,37.57f,.224f,16.99f,0x05a6a393);
 float edge=-18.55f;
 for(int j=-1;j<=1;j++){
  float mid=j*10.85f,w=j?2.29f:3.39f;
  stairs(mid,57.55f,.66f,w,deck-.66f,8,2.45f,stone);
  railing(edge,mid-w*.5f-.18f,deck,60.1f);edge=mid+w*.5f+.18f;
 }
 railing(edge,18.55f,deck,60.1f);
 for(int s=-1;s<=1;s+=2)horseWall(s*18.92f,68.32f,17.34f,11.3f,15.91f,3,.44f);
 box(0,6.1f,76.92f,37.9f,12.2f,.43f,wall);block(0,76.92f,38,.43f);
 box(0,8.87f,69.29f,37.5f,.21f,14.69f,wood);
 for(int k=0;k<4;k++){
  float z=60.83f+k*4.79f;
  for(int i=0;i<12;i++){
   float x=xs[i];
   column(x,z,deck,6.56f,k==0?1:2);
   if(k<3){
    pole({x,8.63f,z},{x,8.63f,z+4.79f},.197f,.197f,wood,14);
    beam({x,7.07f,z},{x,8.42f,z+.96f},.22f,.216f,lightwood);
    beam({x,8.42f,z+3.83f},{x,7.07f,z+4.79f},.22f,.216f,wood);
   }
   if(i<11){
    float span=xs[i+1]-x,mid=x+span*.5f;
    moonBeam(x,xs[i+1],k?7.64f:7.205f,z,k<2);
    if(!k){
     bracket(x,8.025f,z,1.09f,1);bracket(mid,8.025f,z,.97f,1);
     box(mid,7.922f,z,span,.27f,.34f,wood);
     box(mid,7.812f,z-.182f,span,.036f,.02f,green);
     for(int j=0;j<7;j++){
      V t{x+span*(j+.5f)/7,7.93f,z-.179f};
      bulb(t,.073f,.070f,.027f,j%2?0x0ba47747:green,8,3);
     }
    }
    if(k==3){plank(mid,deck,75.62f,span,4.91f);latticePanel(mid,7.46f,75.56f,span,.74f,1);}
   }
  }
 }
 // The upper level has bands of dark screens between jambs.
 for(int i=0;i<11;i++){
  float a=xs[i],b=xs[i+1],w=b-a;
  for(int j=0;j<4;j++){
   float x=a+w*(j+.5f)/4;
   latticePanel(x,10.94f,62.71f,w/4,2.71f,1,0x02714e36);
   plank(x,8.99f,62.73f,w/4,.69f);
  }
  box(a,10.57f,62.52f,.22f,3.55f,.28f,wood);
  box((a+b)*.5f,12.16f,62.39f,w,.263f,.29f,wood);
  bracket(a,12.28f,62.54f,.77f,1);
  if(i==0||i==10){
   latticePanel((a+b)*.5f,4.64f,61.12f,w,4.36f,1);
   block((a+b)/2,61.12f,w,.15f);
  }
 }
 block(0,75.64f,37,.22f);
 tablet(0,11.45f,61.41f,4.46f,1.63f,0);
 {Basis s=local(0,0,69.22f);roof(37.68f,15.99f,12.75f,3.12f,2);frame=s;}
 // Lean-to skirt, independent from the upper gable roof.
 float w=37.55f;
 panel({-w/2,8.78f,58.69f},{w/2,8.78f,58.69f},{w/2,9.86f,62.7f},{-w/2,9.86f,62.7f},0x0e454343);
 for(int j=0;j<5;j++){
  float u=.15f+j*.921f;pole({-w/2,8.53f+u*.27f,58.69f+u},{w/2,8.53f+u*.27f,58.69f+u},.126f,.126f,wood,12);
 }
 for(int i=0;i<180;i++){
  float x=w*((i+.5f)/180-.5f);pole({x,8.68f,58.64f},{x,9.76f,62.7f},.068f,.072f,vary(lightwood),8);
 }
 section(1,1);
 for(int i=0;i<202;i++){
  float x=-w/2+i*w/202;
  for(int j=0;j<21;j++){
   V t{x,8.836f+1.08f*j/21,58.69f+4.01f*j/21},b{0,1.08f/21,4.01f/21};
   chinaTile(t,b,.057f,9,true,vary(cap),.011f);
   chinaTile(t+X*.093f,b,.0925f,6,false,vary(slate),.011f);
  }
  pole({x,8.84f,58.722f},{x,8.84f,58.647f},.068f,.075f,vary(cap),15);
 }
 section(1);
 for(int i=0;i<12;i++){
  float x=xs[i];pole({x,8.99f,69.21f},{x,15.52f,69.21f},.17f,.15f,wood,12);
  pole({x,12.15f,62.8f},{x,12.15f,76.46f},.21f,.21f,wood,12);
 }
}
void gallery(float x,float z,float l,float w,float e){
 Basis b=local(x,0,z,PI*.5f);
 roof(l,w,e,1.15f,0);
 for(int k=-1;k<=1;k+=2){
  float a=k*(w/2-.62f);
  box(0,e-.35f,a,l,.33f,.31f,wood);
  int n=(int)(l/3.03f);
  for(int j=0;j<=n;j++){
   float u=-l/2+.23f+j*(l-.46f)/n;column(u,a,.18f,e-.54f);bracket(u,e-.4f,a,.56f,0);
   if(j<n&&k==1)box(u+l/n/2,.55f,a,l/n,.15f,.41f,wood);
  }
 }
 frame=b;
}
void ritualHall(){
 section(2);
 // Six square stone columns at the eave, two rows of twelve, four large central posts.
 const float ax[6]={-13.8f,-8.4f,-3.02f,3.02f,8.4f,13.8f};
 for(int i=0;i<6;i++){
  float x=ax[i];column(x,37.2f,1.26f,7.08f,1);bracket(x,8.24f,37.2f,1.33f,1);
  if(i<5){moonBeam(x,ax[i+1],7.78f,37.2f,true);bracket((x+ax[i+1])/2,8.24f,37.2f,1.21f,1);}
  pole({x,8.26f,37.17f},{x,8.26f,51.3f},.26f,.26f,wood,13);
  pole({x,8.44f,41},{x,10.17f,41},.156f,.156f,wood,12);
  pole({x,8.44f,47.2f},{x,10.17f,47.2f},.156f,.156f,wood,12);
  pole({x,10.21f,40.5f},{x,10.21f,47.9f},.244f,.244f,lightwood,14);
  pole({x,10.33f,44.3f},{x,11.88f,44.3f},.17f,.17f,wood,12);
 }
 for(float z=41;z<=50;z+=8){
  for(int j=0;j<12;j++){
   float x=(j-5.5f)*2.67f;column(x,z,1.26f,7.23f);
   bracket(x,8.49f,z,.96f,1);
   if(j<11)moonBeam(x,x+2.67f,8.04f,z,false);
  }
 }
 for(int s=-1;s<=1;s+=2){
  for(int t=-1;t<=1;t+=2)column(s*4.93f,44.9f+t*2.38f,1.26f,9.04f,2);
  horseWall(s*16.05f,44.4f,17.46f,10.14f,13.415f,3);
 }
 for(float x=-6;x<=6;x+=2.0f){plank(x,1.26f,51.12f,2,4.89f);latticePanel(x,6.96f,51.12f,2,1.62f,1);}
 block(0,51.12f,14,.21f);tablet(0,7.22f,40.66f,5.04f,1.465f,1);
 box(0,8.58f,37.2f,31.5f,.36f,.41f,wood);
 box(0,.8f,43.17f,32,.92f,19.16f,pave);
 stairs(0,31.61f,.31f,5.62f,.95f,5,1.98f,stone);
 for(int d=-1;d<=1;d+=2){
  stairs(d*9.1f,32.01f,.31f,2.89f,.95f,5,1.58f,stone,false);
  {Basis rev=local(d*9.1f,0,53.98f,PI);stairs(0,0,.66f,3.51f,.60f,3,1.23f,stone,false);frame=rev;}
 }
 {Basis b=local(0,0,44.37f);roof(31.9f,17.68f,8.92f,3.45f,1);frame=b;}
}
void frontGate(){
 section(2);
 box(0,.092f,3.06f,31.55f,.184f,7.27f,0x05a19b8c);
 for(int k=-1;k<=1;k+=2){
  float z=3.05f+2.67f*k;
  const float px[]={-13.8f,-8.34f,-3.56f,3.56f,8.34f,13.8f};
  for(int j=0;j<6;j++){
   float x=px[j];column(x,z,.18f,5.2f,k<0?1:0);bracket(x,5.31f,z,.98f,1);
   if(j<5)moonBeam(x,px[j+1],5.017f,z,true);
  }
  box(0,5.44f,z,30.75f,.276f,.34f,wood);
  horseWall(k*15.78f,3.1f,8.27f,6.62f,8.04f,2);
  plank(k*11.8f,.184f,2.65f,7.44f,5.19f);block(k*11.8f,2.65f,7.46f,.22f);
  plank(k*3.75f,.184f,2.65f,2.51f,5.2f,0x02845839);
  for(int j=0;j<4;j++)box(k*3.75f,.94f+j*1.17f,2.534f,2.48f,.116f,.117f,lightwood);
 }
 block(0,2.65f,10.1f,.26f);
 for(int k=-1;k<=1;k+=2){
  plank(k*1.246f,.184f,2.64f,2.48f,5.24f,0x02845036);
  float x=k*1.246f;
  panel({x-1.184f,.33f,2.459f},{x+1.184f,.33f,2.459f},{x+1.184f,4.76f,2.459f},{x-1.184f,4.76f,2.459f},(SIGN<<24)|(k<0?3:4));
  x=k*3.75f;
  panel({x-1.073f,2.21f,2.46f},{x+1.073f,2.21f,2.46f},{x+1.073f,4.76f,2.46f},{x-1.073f,4.76f,2.46f},(SIGN<<24)|(k<0?5:6));
  bulb({k*.29f,2.14f,2.404f},.171f,.18f,.072f,gold,12,6);
  box(k*2.91f,.735f,1.824f,.69f,1.11f,1.34f,stone);
  pole({k*2.91f-.29f,1.41f,1.713f},{k*2.91f+.29f,1.41f,1.713f},.53f,.53f,grey,18);
 }
 tablet(0,4.39f,.011f,6.47f,1.057f,2);
 // Flanking gates leave the main timber doors closed.
 for(int s=-1;s<=1;s+=2){
  Basis a=local(s*6.59f,0,-4.31f);
  for(int i=-1;i<=1;i+=2){column(i*1.747f,0,0,3.98f,1);bracket(i*1.747f,3.98f,0,.792f,1);}
  box(0,3.89f,0,3.731f,.362f,.39f,wood);roof(4.628f,2.061f,4.381f,.899f);frame=a;
 }
 for(int i=-5;i<=5;i++){
  Basis a=local(i*.887f,0,-10.259f+.033f*i*i,.071f*i);
  box(0,1.562f,0,.94f,3.124f,.246f,wall);box(0,.292f,0,.94f,.594f,.286f,0x097f7662);
  box(0,3.225f,0,.94f,.242f,.442f,slate);block(0,0,.935f,.244f);frame=a;
 }
 {Basis b=local(0,0,3.04f);roof(31.52f,8.73f,5.91f,1.99f,1);frame=b;}
 // Transverse partition and side galleries.
 for(int k=-1;k<=1;k+=2){
  gallery(k*13.35f,12.19f,10.19f,4.45f,4.49f);
  gallery(k*14.25f,26.61f,15.63f,4.91f,5.77f);
  box(k*15.81f,2.47f,12, .33f,4.94f,10.12f,wall);block(k*15.81f,12,.33f,10.12f);
  box(k*16.76f,3.05f,26.71f,.38f,6.1f,18.03f,wall);block(k*16.76f,26.71f,.38f,18.03f);
  plank(k*9.3f,.18f,17.22f,13.71f,4.19f);block(k*9.3f,17.22f,13.71f,.27f);
  column(k*2.446f,16.01f,.21f,4.41f);
  box(k*17.43f,3.97f,56.37f,.36f,7.94f,7.93f,wall);block(k*17.43f,56.37f,.36f,7.94f);
 }
 {Basis b=local(0,0,17.43f);roof(33.6f,4.05f,4.91f,1.48f,1);frame=b;}
}
void tree(float,float,float,float,int);
void temple(){
 Basis save=local(TX,0,0);baolun();ritualHall();frontGate();
 section(2);
 box(0,.073f,11.8f,31.7f,.15f,11.7f,pave);
 box(0,.145f,25.42f,33.14f,.32f,16.35f,pave);
 box(0,.295f,56.38f,35.4f,.73f,7.25f,pave);
 for(int s=-1;s<=1;s+=2){
  for(int j=0;j<4;j++){
   float x=s*(4.86f+(j%2)*4.57f),z=21.91f+(j/2)*6.16f;
   box(x,.407f,z,3.62f,.222f,4.56f,stone);
   box(x,.543f,z,3.27f,.105f,4.22f,0x0a65593d);block(x,z,3.61f,4.55f);
   section(4);tree(x,.53f,z,s==-1&&j==3?8.4f:1.91f,j%3);section(2);
  }
 }
 for(int j=0;j<21;j++)box(0,j<9?.15f:.312f,7+j*1.21f,4.51f,.039f,1.195f,vary(0x039e9785,.08f));
 // North annex, white boundary walls and raised stone entry.
 box(-20.91f,3.01f,43.6f,8.91f,6.02f,13.19f,wall);block(-20.91f,43.6f,8.91f,13.19f);
 {Basis b=local(-20.91f,0,43.6f,PI/2);roof(14.43f,9.87f,6.075f,2.31f);frame=b;}
 frame=save;flush();
}
