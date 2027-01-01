// A compact interpretation of the street and water network, not cadastral data.
constexpr float wy=-.66f;
u32 treeProxy[10000];
void tree(float x,float y,float z,float h,int kind){
 u32 main=kind==0?0x066d8138:kind==1?0x068b9338:kind==2?0x06b06322:kind==3?0x064d652e:0x06a69436;
 int n=h>4?9:4;
 V root{x,y,z},c=root+V{rnd(-.071f,.071f),.41f,0}*h;
 pole(root,c,h*.031f,h*.017f,dark,8);
 if(h>3.8f){treeProxy[no]=main;block(x,z,h*.04f,h*.04f);}
 for(int j=0;j<n;j++){
  float a=j*2.397f+rn()*.45f;
  V u=V{cosf(a),0,sinf(a)}*h;
  V end=c+u*rnd(.117f,.276f)+Y*((.06f+j*.38f/n)*h);
  V bend=lerp(c,end,.59f)-Y*(h*.038f);
  pole(lerp(root,c,rnd(.64f,1)),bend,.012f*h,.008f*h,dark,5,false);
  pole(bend,end,.0085f*h,.003f*h,wood,5,false);
  for(int k=0;k<3;k++){
   float a=rn()*TAU;
   V p=end+V{cosf(a)*.10f,rnd(-.04f,.108f),sinf(a)*.1f}*h;
   float r=rnd(.085f,.176f)*h;
   u32 leaf=vary(main,.24f);
   bulb(p,r,r*rnd(.68f,1.152f),r,leaf,6,3,.235f);
   if(h>2.7f)for(int l=0;l<15;l++){
    V t=p+V{rnd(-1,1),rnd(-.84f,1.04f),rnd(-1,1)}*r;
    leafTri(t-X*(r*.137f),t+V{.09f,.124f,.09f}*r,t+V{.106f,-.084f,-.164f}*r,vary(leaf,.28f));
   }
  }
 }
}
// Add small irregular sprays around each crown only in detailed mode.
// Keep the planting seed independent from the level of detail.
void crownFringe(){
 section(4,1);
 for(int i=0;i<no;i++){
  Obstacle ob=obstacles[i];if(ob.w!=ob.d||ob.w<.081f||ob.w>.26f)continue;
  if(ob.x< -22&&ob.x> -74&&ob.z<80&&ob.z> -9)continue;
  // Only post-process tree anchors, not square timber columns.
  if(!treeProxy[i])continue;
  float h=ob.w/.02f;
  for(int j=0;j<43;j++){
   float a=rnd(0,TAU),d=rnd(.1f,.302f),t=rnd(.47f,.885f);
   V p=V{ob.x,0,ob.z}+V{cosf(a)*d,t,sinf(a)*d}*h;
   float r=h*rnd(.061f,.127f);
   u32 leaf=vary(treeProxy[i],.265f);
   for(int k=0;k<32;k++){
    V mid=p+V{rnd(-.99f,.99f),rnd(-.76f,.82f),rnd(-1,1)}*r;
    V q{rnd(-.22f,.22f),rnd(-.24f,.26f),rnd(-.23f,.23f)};
    V v{q.y,-q.x,q.x};
    leafTri(mid-q*r,mid+v*(r*1.23f),mid+q*(r*.65f),vary(leaf,.19f));
   }
  }
 }
}
void lantern(float x,float y,float z,float size=1){
 float r=.325f*size;
 cyl(x,y,z,.018f,size*.81f,dark,6);
 bulb({x,y,z},r,r*1.162f,r,red,10,6);
 for(int j=-1;j<2;j+=2){
  cyl(x,y+j*r-.025f,z,r*.59f,.063f,gold,10);
  cyl(x,y+j*r-.054f,z,r*.45f,.11f,dark,8);
 }
 pole({x,y-r,z},{x,y-1.81f*r,z},.019f,.048f,red,6);
}
float bank(float x){return -10.33f+1.66f*sinf(.074f*x+.72f)+.642f*sinf(.176f*x);}
float lake(float x){return smooth(40,60,x)*(1-smooth(94,119,x));}
float narrow(float x){return bank(x)-3.94f-lake(x)*(45.62f+1.11f*sinf(x*.265f));}
float river(float x){return 87.68f+3.54f*sinf(.076f*x)+.92f*sinf(.24f*x);}
float street(float x){return 11.64f+2.05f*sinf(x*.075f)-.78f*cosf(x*.137f);}
float arch(float z){return 2.51f*sat(1-absf(z+37.1f)/6.15f);}
float bx=72;
void ground(){
 section(5);
 for(int i=-164;i<164;i+=2){
  float a=i,b=i+2;
  float za[]={-184,narrow(a),bank(a),river(a),river(a)+9.7f,180},
   zb[]={-184,narrow(b),bank(b),river(b),river(b)+9.7f,180};
  for(int j=0;j<5;j++){
   if(j==1||j==3){
    panel({a,wy,za[j]},{b,wy,zb[j]},{b,wy,zb[j+1]},{a,wy,za[j+1]},0x08406963);
    for(int k=j;k<=j+1;k++){
     V u{a,0,za[k]},v{b,0,zb[k]};
     panel(u,v,v-Y*1.37f,u-Y*1.37f,0x09666151);
     beam(u-Y*.083f,v-Y*.083f,.296f,.178f,vary(stone,.091f));
    }
   }else{
    float first=za[j],next=zb[j];int parts=(int)((za[j+1]-za[j])/13)+1;
    for(int k=0;k<parts;k++){
     float p=mix(za[j],za[j+1],(k+1.f)/parts),q=mix(zb[j],zb[j+1],(k+1.f)/parts);
     u32 col=(absf(a)>122||j==4||first<-108)?0x0a9c9748:0x05878373;
     panel({a,0,first},{b,0,next},{b,0,q},{a,0,p},col);
     first=p;next=q;
    }
   }
  }
 }
 // Raised, tessellated paving on the sinuous main lane, with a pair of gutters.
 for(int i=-53;i<181;i++){
  float a=i*.515f,b=a+.51f;
  for(int j=-2;j<=2;j++){
   float z0=street(a)+j*1.14f,z1=street(b)+j*1.14f;
   panel({a,.027f,z0-.568f},{a,.027f,z0+.568f},{b,.027f,z1+.568f},{b,.027f,z1-.568f},vary(0x05938f81,.087f));
  }
  for(int j=-1;j<=1;j+=2)beam({a,.01f,street(a)+j*2.21f},{b,.01f,street(b)+j*2.21f},.145f,.041f,grey);
 }
}
void longBridge(){
 // Raised span flanked by plain stone causeways and low lotus-shaped stone posts.
 section(3);float left=narrow(bx)-.9f,right=bank(bx)+1.03f;
 for(int s=-1;s<=1;s+=2){
  float tip=s<0?left:right;
  int n=(int)(absf(tip+37.1f)-6.12f);
  for(int i=0;i<n;i++){
   float v=mix(-37.1f+s*6.15f,tip,(float)i/n),u=mix(-37.1f+s*6.15f,tip,(i+1.f)/n);
   box(bx,-.11f,(u+v)/2,3.05f,.414f,absf(u-v)-.005f,vary(0x03ad9f85,.08f));
   if(i%4==0){
    box(bx,-.658f,v,2.95f,.79f,.665f,0x09696150);
    for(int k=-1;k<=1;k+=2){
     float x=bx+k*1.33f;
     box(x,.17f,v,.42f,.18f,.42f,stone);
     cyl(x,.26f,v,.183f,.164f,grey,8);cyl(x,.408f,v,.215f,.072f,stone,8);
     bulb({x,.47f,v},.172f,.096f,.172f,stone);
    }
   }
  }
  for(int j=0;j<16;j++){
   float a=-37.1f+s*6.15f*(1-j/16.f),b=a-s*6.15f/16.f;
   float h=.104f+arch(b);
   box(bx,h-.208f,(a+b)/2,2.91f,.416f,absf(a-b),vary(granite,.09f));
  }
  for(int k=-1;k<=1;k+=2){
   V u{bx+k*1.39f,.163f,-37.1f+s*6.15f},v{u.x,2.658f,-37.1f};
   solid(u-X*.125f,v-X*.125f,v+Y*.655f-X*.125f,u+Y*.655f-X*.125f,X*.25f,stone);
   beam(u+Y*.66f,v+Y*.66f,.30f,.12f,granite);
   for(int j=0;j<3;j++){V t=lerp(u,v,j/3.f);box(t.x,t.y+.42f,t.z,.327f,.87f,.33f,grey);bulb(t+Y*.89f,.175f,.15f,.175f,stone);}
  }
 }
 for(int i=0;i<36;i++){
  float z=-43.25f+i*12.30f/36,v=z+12.3f/36;
  auto top=[](float a){return -.839f+2.82f*root(mx(0.f,1-sq((a+37.1f)/3.91f)));};
  float a=top(z),b=top(v);
  solid({bx-1.44f,a,z},{bx-1.44f,b,v},{bx-1.44f,arch(v)+.085f,v},{bx-1.44f,arch(z)+.085f,z},X*2.88f,vary(0x09857a66,.11f));
 }
 for(int j=0;j<21;j++){
  float a=PI*j/21,b=PI*(j+1)/21;
  auto arc=[](float t,float r){return V{bx-1.524f,-.825f+(2.789f+r)*sinf(t),-37.1f+(3.91f+r)*cosf(t)};};
  solid(arc(a,0),arc(b,0),arc(b,.37f),arc(a,.37f),X*3.048f,vary(0x03a29176,.09f));
 }
}
constexpr float coveredX=10;
void crossing(float x,bool covered=false,bool east=false){
 float z=east?river(x)+4.85f:(narrow(x)+bank(x))/2,l=east?11.9f:bank(x)-narrow(x)+1.92f;
 box(x,-.091f,z,3.385f,.41f,l,0x03a79e8b);
 for(int s=-1;s<=1;s+=2){
  box(x,-.44f,z+s*(l/2-.81f),3.29f,.854f,.65f,grey);
  if(covered){
   for(int k=-1;k<=1;k+=2){
    column(x+s*1.39f,z+k*1.77f,.105f,3.41f);bracket(x+s*1.39f,3.55f,z+k*1.77f,.76f,0);
   }
   box(x+s*1.394f,.597f,z,.17f,.215f,3.68f,wood);
   box(x+s*1.396f,1.017f,z,.122f,.154f,3.64f,wood);
   box(x+s*1.395f,3.12f,z,.33f,.403f,3.88f,wood);
   lantern(x+s*1.39f,2.9f,z+2.17f,.78f);
  }
 }
 if(covered){Basis b=local(x,0,z,PI/2);roof(5.5f,4.395f,3.81f,1.12f);frame=b;}
}
void house(float x,float z,float w,float d,float h,float angle,int kind,bool full){
 flush();Basis save=local(x,0,z,angle);u32 plaster=vary(wall,.066f);
 block(0,0,w,d);
 box(0,h*.5f,0,w,h,d,plaster);
 box(0,.436f,0,w+.077f,.889f,d+.07f,vary(0x09656059));
 float front=-d/2;int levels=kind%3==1?2:3;
 // Stepped firewalls on lateral gables.
 for(int s=-1;s<=1;s+=2){
  float u=s*w*.5f;
  if(full)horseWall(u,0,d+.274f,h+.375f,h+2.06f,levels,.221f);
  else {box(u,h+.39f,0,.169f,.97f,d,wall);box(u,h+.956f,0,.249f,.196f,d+.226f,slate);
        box(u,h+1.31f,0,.194f,.69f,d*.47f,wall);box(u,h+1.66f,0,.229f,.122f,d*.49f,cap);}
 }
 if(full)roof(w-.073f,d+1.25f,h+.023f,1.76f,0);
 else{
  for(int j=-1;j<=1;j+=2)panel({-w/2,h+1.62f,0},{w/2,h+1.62f,0},{w/2,h,j*(d/2+.43f)},{-w/2,h,j*(d/2+.43f)},0x0e383e40);
  box(0,h+1.65f,0,w,.192f,.244f,cap);
 }
 float f=front-.12f;
 int bays=mx(2,(int)(w/2.32f));
 if(h>5.49f){
  for(int j=0;j<bays;j++){
   float a=(j+.5f)*w/bays-w*.5f,b=kind==1?1.54f:.838f;
   if(full&&kind!=3)latticePanel(a,h-1.655f,f,b,1.29f,0,dark);
   else {box(a,h-1.592f,f,b*.78f,1.16f,.075f,black);box(a,h-2.18f,f,b,.097f,.26f,grey);}
  }
  if(full&&kind==1){
   box(0,h-2.61f,f-.36f,w-.4f,.2f,1.01f,wood);
   box(0,h-1.97f,f-.88f,w-.4f,.116f,.112f,dark);
   for(int i=0;i<(int)(w/.212f)-2;i++)box(-w/2+.33f+i*.212f,h-2.27f,f-.88f,.07f,.63f,.07f,wood);
  }
 }
 float center=(kind%3-1)*w*.173f;
 if(full){
  plank(center,.124f,f,1.83f,2.79f,kind==1?lightwood:wood);
  for(int s=-1;s<=1;s+=2){
   box(center+s*1.04f,1.54f,f-.09f,.255f,3.084f,.319f,stone);
   bulb({center+s*.113f,1.37f,f-.202f},.073f,.082f,.04f,gold,7,4);
   if(kind!=0)box(center+s*.848f,1.61f,f-.157f,.127f,2.4f,.013f,0x0f942618);
  }
  box(center,.091f,f-.19f,2.59f,.198f,.66f,grey);
  for(int i=0;i<3;i++)box(center,3.086f+i*.134f,f-.051f,2.73f+i*.157f,.139f,.4f+.194f*i,i==2?slate:stone);
  for(int k=-4;k<=4;k++)box(center+k*.273f,3.22f,f-.38f,.146f,.156f,.15f,grey);
  if(kind!=3)lantern(center+1.175f,2.59f,f-.61f,.897f);
  if(kind==1||kind==2){
   lantern(center-1.175f,2.59f,f-.61f,.894f);
   float x=center>0?-w*.352f:w*.352f;
   latticePanel(x,1.83f,f,1.33f,1.53f,0);
   box(x,.98f,f-.127f,1.62f,.14f,.28f,grey);
  }
  if(w>8.1f&&kind%2==0){
   float a=w*.37f;pole({a,.08f,f-.49f},{a,.51f,f-.49f},.217f,.322f,0x03704f37,10);
   cyl(a,.513f,f-.49f,.348f,.076f,0x0384583e,12);
   for(int k=0;k<13;k++)leafTri({a-.06f,.57f,f-.46f},{a+.06f,.57f,f-.55f},{a+rnd(-.45f,.45f),rnd(.8f,1.3f),f+rnd(-.91f,-.13f)},vary(grass));
  }
 }else{box(center,1.484f,f,1.79f,2.98f,.158f,wood);box(center,3.016f,f,2.126f,.229f,.655f,slate);}
 frame=save;
}

void archway(){
 // Zhongying watchtower straddling a crossroads.
 Basis b=local(22.65f,0,street(22.65f),-PI/2);
 for(int j=-1;j<=1;j+=2){
  box(j*2.165f,2.15f,0,1.515f,4.3f,4.23f,wall);
  block(j*2.165f,0,1.515f,4.23f);
  box(j*2.165f,.53f,0,1.577f,1.1f,4.29f,0x09746d61);
 }
 for(int i=0;i<20;i++){
  float t=PI*i/20,s=PI*(i+1)/20;
  auto p=[](float a,float r){return V{cosf(a)*r,2.51f+sinf(a)*r,-2.117f};};
  V a=p(t,1.4f),v=p(s,1.4f);
  solid(a,v,{v.x,4.32f,v.z},{a.x,4.32f,a.z},Z*4.234f,wall);
  solid(a-Z*.046f,v-Z*.046f,p(s,1.552f)-Z*.046f,p(t,1.552f)-Z*.046f,Z*.049f,stone);
 }
 box(0,5.51f,0,5.86f,2.417f,4.237f,wall);
 pole({0,5.916f,-2.174f},{0,5.916f,-2.121f},.466f,.466f,grey,23);
 pole({0,5.916f,-2.18f},{0,5.916f,-2.178f},.366f,.366f,black,23);
 box(0,4.66f,-2.153f,2.72f,.822f,.11f,grey);
 box(0,4.66f,-2.211f,2.491f,.643f,.04f,stone);
 roof(6.53f,5.688f,6.697f,1.69f);
 frame=b;
}
void shrine(){
 // South entrance court, paired verandahs, main hall and smaller sleeping hall.
 Basis b=local(68,0,-65.45f,PI);
 box(0,.136f,11.63f,19.38f,.283f,24.764f,pave);
 for(int j=-1;j<=1;j+=2){
  horseWall(j*9.45f,11.513f,23.73f,5.835f,8.93f,3);
  for(int i=0;i<3;i++)column(j*(2.f+i*3.333f),-.11f,.25f,4.716f,1);
  gallery(j*7.61f,6.444f,6.97f,3.82f,4.05f);
  plank(j*5.644f,.27f,1.6f,7.33f,3.55f);block(j*5.644f,1.6f,7.33f,.23f);
  lantern(j*2.39f,4.02f,-.616f);
 }
 for(int i=0;i<3;i++){
  float z=i==0?1.518f:i==1?13.41f:21.45f;float e=i==0?5.34f:i==1?6.814f:6.16f;
  Basis s=local(0,0,z);
  roof(18.99f,i?6.84f:4.926f,e,i?2.17f:1.63f);
  for(int k=-2;k<=2;k++){
   column(k*3.8f,1.39f,.26f,e-.31f);bracket(k*3.8f,e-.18f,1.392f,.729f,1);
   if(i>0&&k<2)moonBeam(k*3.8f,(k+1)*3.8f,e-.689f,1.39f,true);
  }
  if(i==2){plank(0,.28f,1.654f,18.99f,5.851f);block(0,1.654f,19,.3f);}
  frame=s;
 }
 box(0,4.664f,-.16f,18.97f,.355f,.446f,wood);
 frame=b;
}
void trays(){
 section(3);
 for(int j=0;j<5;j++)for(int i=0;i<9;i++){
  float x=79.3f+j*1.85f,z=-69.5f-i*1.94f;
  cyl(x,.035f,z,.801f,.149f,0x02be864c,18);
  cyl(x,.187f,z,.741f,.026f,i%4==1?0x0be8ad30:red,18);
  for(int k=0;k<48;k++){
   float a=rn()*TAU,d=.665f*root(rn());V p{x+d*cosf(a),.216f,z+d*sinf(a)};
   pole(p,p+V{rnd(-.07f,.07f),.033f,rnd(-.082f,.082f)},.047f,.016f,vary(i%4==1?gold:0x0fee4b1c,.24f),5,false);
  }
 }
}
void lotuses(){
 section(4);
 for(int i=0;i<42;i++){
  float x=rnd(53,102),z=(i%2?narrow(x)+rnd(1,7):bank(x)-rnd(1,6));
  if(i%5==0)z=rnd(-57,-17);
  for(int j=0;j<56;j++){
   float u=x+rnd(-3.77f,3.77f),v=z+rnd(-3.52f,3.52f);
   if(v<narrow(u)+.28f||v>bank(u)-.24f||absf(u-bx)<1.68f)continue;
   float h=wy+rnd(.029f,.177f),d=rnd(.126f,.428f);
   u32 c=vary(i%3==0?0x06908737:0x065c7935,.26f);
   V p{u,h,v};float l=rnd(-.114f,.114f);
   for(int k=0;k<8;k++){
    float a=k*.73f,b=a+.73f;
    leafTri(p,p+V{cosf(a)*d,.038f+l*sinf(a),sinf(a)*d},p+V{cosf(b)*d,.038f+l*sinf(b),sinf(b)*d},c);
   }
   if(j%17==1){
    pole(p-Y*.18f,p+Y*.59f,.016f,.011f,c,5,false);
    for(int k=0;k<6;k++){
     V q=p+V{.072f*cosf(k*TAU/6),.605f,.072f*sinf(k*TAU/6)};
     bulb(q,.057f,.105f,.056f,vary(0x0be09789,.18f),5,3);
    }
   }
  }
 }
}
int homeCount=0;
void houses(){
 section(3);
 // Main rows flex along the street. Openings coincide with lateral alleys.
 for(int k=-1;k<=1;k+=2){
  float pos=-23;
  for(int i=0;i<11;i++){
   float x=pos+4.56f,w=rnd(7.6f,8.94f),d=rnd(9.65f,11.46f);
   float a=street(x),turn=(street(x+1)-street(x-1))*.5f;
   house(x,a+k*(d*.5f+2.86f),w,d,rnd(6.31f,9.18f),turn+(k<0?PI:0),int(rn()*4),true);homeCount++;
   pos+=9.59f+(i%3==2?3.14f:0);
  }
 }
 archway();
 for(int j=0;j<4;j++){
  float z=33+j*13.97f;
  for(int i=0;i<11;i++){
   float x=-18+i*11.66f+1.41f*sinf(.1f*z+i);
   if(i%4==0&&j==1)continue;
   house(x,z+1.69f*sinf(.057f*x+3*j),rnd(9.146f,11.105f),rnd(9.581f,11.53f),rnd(5.32f,9.16f),
    (j%2?PI:0)+rnd(-.08f,.08f),(i+j)%4,j==0||j==3);homeCount++;
  }
 }
 for(int j=0;j<6;j++){
  float z=-23.83f-j*14.087f;
  for(int i=0;i<18;i++){
   float x=-91.f+i*11.13f+1.359f*sinf(.131f*z+i);
   if((x>37.8f&&j<=3)||(x>=51&&j>=3&&x<95)||(i==4&&j==0))continue;
   if((i+3*j)%11==0)continue;
   float a=sinf(.062f*x+2.85f*j)*1.39f;
   house(x,z+a,rnd(8.38f,10.72f),rnd(8.2f,10.474f),rnd(5.79f,9.483f),
   ((j%2==0)?PI:0)+rnd(-.075f,.075f),(i+j)%4,j==0||j==3||i==11);homeCount++;
  }
 }
 for(int i=0;i<4;i++)for(int j=0;j<6;j++){
  float x=-80-11.81f*i,z=-2+13.85f*j;
  if(i==0&&j==3)continue;
  house(x,z,10.41f,10.11f,rnd(4.72f,8.239f),.05f+PI*(i%2),j%4,false);homeCount++;
 }
 // A lake-side garden wall with a round opening, wooden landings and ancillary homes.
 for(int i=0;i<4;i++){
  float x=40.14f+i*6.65f;
  if(i==2){
   box(x,1.45f,-63.105f,6.65f,2.9f,.355f,wall);block(x,-63.105f,6.65f,.355f);
   pole({x,1.543f,-62.883f},{x,1.543f,-62.765f},.949f,.949f,grey,24);
   pole({x,1.543f,-62.76f},{x,1.543f,-62.731f},.801f,.801f,black,24);
   for(int j=-3;j<=3;j++)box(x+.205f*j,1.543f,-62.721f,.047f,1.6f*root(1-j*j*.065f),.037f,wood);
  }else{
   box(x,1.47f,-63.1f,6.65f,2.94f,.36f,wall);block(x,-63.1f,6.65f,.36f);
  }
  box(x,2.92f,-63.1f,6.70f,.264f,.557f,slate);
 }
 for(int i=0;i<3;i++){house(99+i*9.72f,-68.61f,9.06f,11.f,6.1f+i*.95f,PI+.079f,i,true);homeCount++;}
}
void plant(){
 section(4);
 for(int i=-122;i<127;i+=5){
  float a=i+rnd(-1.1f,1.1f);
  tree(a,0,river(a)+rnd(11.1f,17.6f),rnd(5.6f,12.68f),int(rn()*5));
  if(a< -62||a>60)tree(a,0,river(a)-1.71f,rnd(4.6f,9.21f),int(rn()*5));
  if(absf(a-72)>6&&absf(a+46)>10&&absf(a-10)>8&&absf(a+12)>5&&absf(a-34)>4){
   if(rn()>.43f||a>48)tree(a,0,bank(a)+rnd(.89f,1.81f),rnd(4.1f,9.85f),int(rn()*5));
   if(a>52)tree(a,0,narrow(a)-1.34f,rnd(3.1f,8.41f),int(rn()*5));
  }
 }
 for(int i=-114;i<121;i+=11){
  tree(i,0,-105+rnd(-3,2),rnd(5,13),i%3==0?4:3);
  tree(121+rnd(-2,6),0,i,rnd(5,13),i%3==0?0:3);
 }
 for(int i=0;i<14;i++){
  float x=i*7.69f-18;
  if(absf(x-22.65f)>5.9f&&i%2)tree(x,0,street(x)+2.119f,rnd(2.6f,5.6f),i%4);
 }
}
void hills(){
 section(6);
 for(int i=0;i<8;i++){
  float a=-185+i*48.f;
  box(a,-5,0,48,4.0f,499,0x0a7c833c);
 }
 flush();
 // Three irregular, receding ranges with connected silhouettes.
 for(int ring=0;ring<3;ring++){
  constexpr int N=289,M=18;V prev[M+1];
  for(int i=0;i<=N;i++){
   float t=TAU*i/N,dx=cosf(t),dz=sinf(t);V p{};
   for(int j=0;j<=M;j++){
    float u=j/(float)M;
    float d0=134+ring*105+u*(154+ring*62),d=d0+18*sinf(3*t+ring)+9*sinf(7*t);
    float summit=(.64f+.31f*sinf(4*t+ring*9)+.19f*cosf(9*t+ring)+.159f*sinf(t*16.99f))*(41+ring*35)+28+ring*20;
    float a=dx*d,b=dz*d;
    float y=(-4+(.64f*fractal(a*.024f,b*.024f)+.675f)*summit*sinf(u*PI))*(ring==0?.454f:.63f);
    V q{a,y,b};
    if(i>0&&j>0)panel(prev[j-1],prev[j],q,p,vary(ring==0?0x07465636:ring==1?0x073b5545:0x07324850,.055f));
    if(j)prev[j-1]=p;p=q;
   }
   prev[M]=p;
  }
 }
}
bool inBridge(float x,float z){
 if(z>78)return absf(x+9)<1.36f||absf(x-62)<1.36f;
 return absf(x-72)<1.105f||absf(x-10)<1.225f||absf(x+12)<1.425f||absf(x-34)<1.425f||absf(x+46)<1.425f;
}
API int safe(float x,float z){
 if(x< -117||x>120||z< -109||z>108||blocked(x,z))return 0;
 if((z>narrow(x)-.17f&&z<bank(x)+.17f)||(z>river(x)-.17f&&z<river(x)+9.87f))
  return inBridge(x,z);
 float u=absf(x-TX);
 if(u<18.81f&&z>=57.29f&&z<60.2f&&u>1.68f&&absf(u-10.85f)>1.14f)return 0;
 if(u<16.1f&&z>=32.f&&z<33.7f&&u>2.79f&&absf(u-9.1f)>1.435f)return 0;
 if(u<16.1f&&z>52.25f&&z<53.86f&&absf(u-9.1f)>1.716f)return 0;
 return 1;
}
API float floorAt(float x,float z){
 if(inBridge(x,z)){
  if(z>narrow(x)-.87f&&z<bank(x)+1.257f)return .115f+(absf(x-72)<1.17f?arch(z):0);
  if(z>river(x)-1.12f&&z<river(x)+10.84f)return .12f;
 }
 float a=absf(x-TX);
 if(a<19&&z>=54&&z<77)return .66f+1.56f*sat((z-57.55f)/2.45f);
 if(a<16.31f&&z>-.52f&&z<54){
  if(z<17.51f)return .189f;
  if(z<=52.76f)return .315f+.946f*sat((z-31.61f)/1.98f);
  return 1.26f-.60f*sat((z-52.76f)/1.22f);
 }
 if(absf(x-68)<9.6f&&z<-64.91f&&z>-89.6f)return .28f;
 return .034f;
}
void waterGarden(){
 section(3);
 // Small waterside rooms adapted to the scale of the entry by the bridge.
 for(int j=0;j<3;j++){
  float x=43.45f-j*3.6f,z=-31.63f;
  if(j==2)continue;
  Basis b=local(x,0,z,PI/2);
  if(j==0){
   for(int k=-2;k<=2;k++){
    float u=2.86f*k;column(u,-.35f,.041f,3.85f,1);bracket(u,3.803f,-.34f,.925f,1);
    if(k<2){moonBeam(u,u+2.86f,3.35f,-.35f,true);latticePanel(u+1.43f,1.996f,1.27f,2.78f,2.93f,0);}
    if(k%2)lantern(u,2.832f,-.769f,.866f);
   }
   block(0,1.58f,11.56f,1.2f);
   box(0,.122f,1.7f,12.23f,.286f,6.77f,stone);
   Basis r=local(0,0,2.18f);roof(13.16f,8.03f,4.26f,1.88f);frame=r;
  }
  frame=b;
 }
 for(int i=0;i<3;i++){
  float x=39.5f+2.26f*i,z=-46.22f;
  box(x,1.275f,z,2.26f,2.55f,.244f,wall);box(x,2.556f,z,2.3f,.216f,.417f,slate);block(x,z,2.26f,.277f);
 }
 section(4);
 for(int k=0;k<8;k++){
  float x=38+rn()*4,z=-49+rn()*3;
  tree(x,0,z,rnd(3.3f,7.1f),k%4);
 }
 tree(45,0,-21,8.39f,2);tree(44.8f,0,-39.8f,10.181f,0);
 tree(57,0,-63.74f,6.882f,4);tree(87,0,-61.55f,8.34f,0);
 for(int j=0;j<29;j++){
  float x=100+j*.482f,z=bank(x)+3+rn()*13;
  tree(x,0,z,rnd(3,9),j%4);
 }
}
void village(){
 ground();houses();longBridge();crossing(10,true);crossing(-12);crossing(34);crossing(-46);
 crossing(-9,false,true);crossing(62,false,true);shrine();trays();lotuses();plant();waterGarden();hills();crownFringe();flush();
}
API int homes(){return homeCount;}
