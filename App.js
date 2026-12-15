import React, {useEffect, useMemo, useState} from 'react';
import {Alert, FlatList, Image, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity, View, ActivityIndicator} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {createClient} from '@supabase/supabase-js';
import {StatusBar} from 'expo-status-bar';
import {Image as RNImage} from 'react-native';
const BRAND_LOGO=require('./assets/sell-and-buy-logo.jpg');
import {BarChart, LineChart, PieChart} from 'react-native-chart-kit';

const PURPLE='#4B0082', PURPLE2='#5B2C8A', GOLD='#D4AF37', WHITE='#FFFFFF', INK='#24152F';
const supabaseUrl=process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const supabase=(supabaseUrl && supabaseKey) ? createClient(supabaseUrl,supabaseKey) : null;
const money=n=>'₦'+Number(n||0).toLocaleString('en-NG');
const styles={page:{flex:1,backgroundColor:'#fff'},pad:{padding:16},title:{fontSize:23,fontWeight:'800',color:PURPLE,marginBottom:12},
  text:{color:INK,fontSize:14},muted:{color:'#766b7d',fontSize:12},input:{borderWidth:1,borderColor:'#e4d9ec',borderRadius:10,padding:12,marginBottom:10,color:INK,backgroundColor:'#fff'},
  btn:{backgroundColor:PURPLE,borderRadius:11,padding:13,alignItems:'center',marginVertical:5},btnText:{color:GOLD,fontWeight:'800'},
  card:{backgroundColor:'#fff',borderWidth:1,borderColor:'#eee7f3',borderRadius:13,padding:12,marginBottom:10},
  header:{backgroundColor:PURPLE,padding:16,paddingTop:12},headerText:{color:GOLD,fontWeight:'900',fontSize:22},tabs:{flexDirection:'row',flexWrap:'wrap',backgroundColor:'#f7f2fa',padding:7},
  tab:{padding:9,margin:3,borderRadius:9,backgroundColor:'#eadff2'},tabOn:{backgroundColor:PURPLE},tabText:{color:PURPLE,fontWeight:'700'},tabTextOn:{color:GOLD,fontWeight:'800'}
};
function Button({title,onPress,secondary=false}){return <TouchableOpacity style={[styles.btn,secondary&&{backgroundColor:PURPLE2}]} onPress={onPress}><Text style={styles.btnText}>{title}</Text></TouchableOpacity>}
function Field({value,onChangeText,placeholder,keyboardType,multiline}){return <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} keyboardType={keyboardType} multiline={multiline} style={[styles.input,multiline&&{minHeight:75,textAlignVertical:'top'}]} placeholderTextColor="#998da1"/>}
function ProductCard({item,onPress}){return <TouchableOpacity style={[styles.card,{width:'48%'}]} onPress={onPress}>
 {item.photo_url?<Image source={{uri:item.photo_url}} style={{width:'100%',height:125,borderRadius:9,backgroundColor:'#f4eef8'}}/>:<View style={{height:125,backgroundColor:'#f4eef8',borderRadius:9,alignItems:'center',justifyContent:'center'}}><Text style={{color:PURPLE}}>No photo</Text></View>}
 <Text style={{fontWeight:'800',color:INK,marginTop:8}} numberOfLines={2}>{item.name}</Text><Text style={{color:GOLD,fontWeight:'900',marginTop:4}}>{money(item.price)}</Text>
 <Text style={styles.muted}>Stock: {item.stock}</Text></TouchableOpacity>}
export default function App(){
 const [ready,setReady]=useState(false),[session,setSession]=useState(null),[profile,setProfile]=useState(null);
 const [page,setPage]=useState('Shop'),[products,setProducts]=useState([]),[orders,setOrders]=useState([]),[cart,setCart]=useState({});
 const [selected,setSelected]=useState(null),[category,setCategory]=useState('All'),[search,setSearch]=useState('');
 const [email,setEmail]=useState(''),[password,setPassword]=useState('');
 const [form,setForm]=useState({name:'',phone:'',address:'',city:'',note:''});
 const [productForm,setProductForm]=useState({name:'',price:'',description:'',stock:'',category:'Fashion'});
 const [photo,setPhoto]=useState(null),[busy,setBusy]=useState(false),[period,setPeriod]=useState('Week');
 const isAdmin=profile?.role==='admin';
 const cartItems=Object.values(cart),total=cartItems.reduce((s,x)=>s+x.price*x.qty,0);
 const categories=['All','Fashion','Electronics','Beauty','Food','Home','Other'];

 async function loadAll(){
  if(!supabase)return;
  const [{data:p},{data:o}]=await Promise.all([supabase.from('products').select('*').eq('active',true).order('created_at',{ascending:false}),supabase.from('orders').select('*,order_items(*)').order('created_at',{ascending:false})]);
  setProducts(p||[]);setOrders(o||[]);
 }
 useEffect(()=>{(async()=>{
  if(!supabase){setReady(true);return}
  const {data:{session:s}}=await supabase.auth.getSession();setSession(s);
  if(s){const {data:u}=await supabase.from('profiles').select('*').eq('id',s.user.id).maybeSingle();setProfile(u)}
  await loadAll();setReady(true);
  const {data:auth}=supabase.auth.onAuthStateChange(async(_e,s)=>{setSession(s);if(!s){setProfile(null);return}const {data:u}=await supabase.from('profiles').select('*').eq('id',s.user.id).maybeSingle();setProfile(u)});
  const channel=supabase.channel('market-live').on('postgres_changes',{event:'*',schema:'public',table:'products'},loadAll).on('postgres_changes',{event:'*',schema:'public',table:'orders'},async payload=>{await loadAll();if(payload.eventType==='INSERT') await Notifications.scheduleNotificationAsync({content:{title:'New Sell and Buy order',body:'A new customer order has arrived.'},trigger:null});}).subscribe();
  return ()=>{auth.subscription.unsubscribe();supabase.removeChannel(channel)};
 })()},[]);
 useEffect(()=>{if(session&&supabase){loadAll()}},[session]);
 async function signIn(){if(!supabase)return;setBusy(true);const {error}=await supabase.auth.signInWithPassword({email,password});setBusy(false);if(error)Alert.alert('Login failed',error.message);else setPage('Dashboard')}
 async function signOut(){await supabase.auth.signOut();setPage('Shop')}
 async function uploadPhoto(){
  const perm=await ImagePicker.requestMediaLibraryPermissionsAsync();if(!perm.granted)return Alert.alert('Permission needed','Allow photo access to select a product photo.');
  const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:.75});if(!result.canceled)setPhoto(result.assets[0].uri);
 }
 async function saveProduct(){
  if(!productForm.name||!productForm.price)return Alert.alert('Missing details','Enter product name and price.');
  setBusy(true);let photo_url=selected?.photo_url||null;
  if(photo&&supabase){const r=await fetch(photo);const blob=await r.blob();const path=`${Date.now()}.jpg`;const {error}=await supabase.storage.from('product-photos').upload(path,blob,{contentType:'image/jpeg',upsert:true});if(error){setBusy(false);return Alert.alert('Photo upload failed',error.message)}photo_url=supabase.storage.from('product-photos').getPublicUrl(path).data.publicUrl}
  const row={name:productForm.name,price:Number(productForm.price),description:productForm.description,stock:Number(productForm.stock||0),category:productForm.category,photo_url};
  const result=selected?await supabase.from('products').update(row).eq('id',selected.id):await supabase.from('products').insert({...row,active:true});
  setBusy(false);if(result.error)return Alert.alert('Save failed',result.error.message);setSelected(null);setPhoto(null);setProductForm({name:'',price:'',description:'',stock:'',category:'Fashion'});setPage('Products');loadAll();
 }
 async function deleteProduct(id){Alert.alert('Delete product?','This product will be removed from the shop.',[{text:'Cancel'},{text:'Delete',style:'destructive',onPress:async()=>{await supabase.from('products').update({active:false}).eq('id',id);loadAll()}}])}
 async function placeOrder(){
  if(!form.name||!form.phone||!form.address||!form.city)return Alert.alert('Complete checkout','Name, phone, full address and city are required.');
  if(!cartItems.length)return Alert.alert('Cart is empty','Add products before checkout.');
  setBusy(true);
  const {data:ord,error}=await supabase.from('orders').insert({buyer_name:form.name,phone:form.phone,address:form.address,city:form.city,note:form.note,total,status:'New Order',buyer_id:session?.user?.id||null}).select().single();
  if(!error){const items=cartItems.map(x=>({order_id:ord.id,product_id:x.id,product_name:x.name,unit_price:x.price,quantity:x.qty}));const r=await supabase.from('order_items').insert(items);if(r.error)Alert.alert('Order issue',r.error.message);else{setCart({});setPage('Confirmation');loadAll()}}
  else Alert.alert('Could not place order',error.message);
  setBusy(false);
 }
 async function updateStatus(order,status){const {error}=await supabase.from('orders').update({status}).eq('id',order.id);if(error)Alert.alert('Update failed',error.message);else{if(status==='Delivered')await supabase.from('notifications').insert({order_id:order.id,buyer_id:order.buyer_id,message:'Your order has been delivered. Thank you for shopping with Sell and Buy'});loadAll()}}
 function addToCart(p){setCart(old=>({...old,[p.id]:{...p,qty:(old[p.id]?.qty||0)+1}}));Alert.alert('Added to cart',p.name+' added to your cart.')}
 const filtered=products.filter(p=>(category==='All'||p.category===category)&&p.name.toLowerCase().includes(search.toLowerCase()));
 const myOrders=orders.filter(o=>o.buyer_id===session?.user?.id || (form.phone&&o.phone===form.phone));
 const stats={buyers:orders.reduce((s,o)=>s+(o.buyer_id?0:0),0),today:orders.filter(o=>new Date(o.created_at).toDateString()===new Date().toDateString()).length,delivered:orders.filter(o=>o.status==='Delivered').length};
 if(!ready)return <View style={[styles.page,{justifyContent:'center',alignItems:'center'}]}><ActivityIndicator color={PURPLE}/><Text style={styles.text}>Loading Sell and Buy…</Text></View>;
 if(!supabase)return <View style={[styles.page,styles.pad]}><Text style={styles.title}>Sell and Buy setup</Text><Text style={styles.text}>Add your Supabase URL and anon key to the .env file, run the SQL in supabase/schema.sql, then start the app. See README.md.</Text></View>;
 return <View style={styles.page}><StatusBar style="light"/><View style={[styles.header,{flexDirection:'row',alignItems:'center',gap:12}]}><RNImage source={BRAND_LOGO} style={{width:54,height:54,borderRadius:10}}/><View><Text style={styles.headerText}>SELL AND BUY</Text><Text style={{color:'#fff',fontSize:12}}>Your Store, Delivered to You!</Text></View></View>
 <View style={styles.tabs}>{(isAdmin?['Dashboard','Products','Add Product','Orders','Shop']:['Shop','Cart','Checkout','My Orders','Admin']).map(t=><TouchableOpacity key={t} onPress={()=>{setSelected(null);setPage(t)}} style={[styles.tab,page===t&&styles.tabOn]}><Text style={page===t?styles.tabTextOn:styles.tabText}>{t}</Text></TouchableOpacity>)}</View>
 <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
 <ScrollView style={styles.pad} keyboardShouldPersistTaps="handled">
 {page==='Shop'&&<><Text style={styles.title}>Discover products</Text><Field value={search} onChangeText={setSearch} placeholder="Search products…"/><ScrollView horizontal showsHorizontalScrollIndicator={false}>{categories.map(c=><TouchableOpacity key={c} onPress={()=>setCategory(c)} style={[styles.tab,category===c&&styles.tabOn]}><Text style={category===c?styles.tabTextOn:styles.tabText}>{c}</Text></TouchableOpacity>)}</ScrollView><View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',marginTop:12}}>{filtered.map(p=><ProductCard key={p.id} item={p} onPress={()=>{setSelected(p);setPage('Product')}}/>)}</View></>}
 {page==='Product'&&selected&&<><TouchableOpacity onPress={()=>setPage('Shop')}><Text style={styles.muted}>‹ Back to shop</Text></TouchableOpacity>{selected.photo_url&&<Image source={{uri:selected.photo_url}} style={{width:'100%',height:240,borderRadius:14,marginVertical:12}}/>}<Text style={styles.title}>{selected.name}</Text><Text style={{color:GOLD,fontSize:23,fontWeight:'900'}}>{money(selected.price)}</Text><Text style={styles.text}>{selected.description}</Text><Text style={styles.muted}>Available: {selected.stock}</Text><Button title="ADD TO CART" onPress={()=>addToCart(selected)}/></>}
 {page==='Cart'&&<><Text style={styles.title}>Your Cart</Text>{cartItems.map(x=><View key={x.id} style={styles.card}><Text style={{fontWeight:'800',color:INK}}>{x.name}</Text><Text style={{color:GOLD}}>{money(x.price)} × {x.qty}</Text><View style={{flexDirection:'row',gap:10}}><Button title="−" onPress={()=>setCart(o=>({...o,[x.id]:{...x,qty:x.qty-1}}))}/><Button title="+" onPress={()=>setCart(o=>({...o,[x.id]:{...x,qty:x.qty+1}}))}/><Button title="Remove" onPress={()=>setCart(o=>{const n={...o};delete n[x.id];return n})}/></View></View>)}<Text style={styles.title}>Total: {money(total)}</Text><Button title="CONTINUE TO CHECKOUT" onPress={()=>setPage('Checkout')}/></>}
 {page==='Checkout'&&<><Text style={styles.title}>Delivery details</Text><Text style={styles.muted}>Payment method: PAY ON DELIVERY ONLY</Text>{[['name','Full Name'],['phone','Phone Number'],['address','Full Delivery Address'],['city','City / Area (e.g. Abeokuta)'],['note','Note (optional)']].map(([k,p])=><Field key={k} value={form[k]} onChangeText={v=>setForm(f=>({...f,[k]:v}))} placeholder={p} multiline={k==='address'||k==='note'} keyboardType={k==='phone'?'phone-pad':'default'}/>)}<Text style={styles.title}>Order total: {money(total)}</Text><Button title={busy?'PLACING ORDER…':'PLACE ORDER — PAY ON DELIVERY'} onPress={placeOrder}/></>}
 {page==='Confirmation'&&<><Text style={styles.title}>Thank you!</Text><Text style={styles.text}>Your order has been received. We will call you to confirm and deliver to you.</Text><Button title="CONTINUE SHOPPING" onPress={()=>setPage('Shop')}/></>}
 {page==='My Orders'&&<><Text style={styles.title}>My Orders</Text><Text style={styles.muted}>Orders linked to your signed-in account or entered phone number.</Text>{myOrders.map(o=><View key={o.id} style={styles.card}><Text style={{fontWeight:'800',color:PURPLE}}>Order #{String(o.id).slice(0,8)}</Text><Text style={styles.text}>{money(o.total)} · {o.status}</Text><Text style={styles.muted}>{new Date(o.created_at).toLocaleString()}</Text></View>)}</>}
 {page==='Admin'&&<><Text style={styles.title}>Team login</Text><Field value={email} onChangeText={setEmail} placeholder="Admin email" keyboardType="email-address"/><Field value={password} onChangeText={setPassword} placeholder="Password"/><Button title="ADMIN LOGIN" onPress={signIn}/></>}
 {page==='Dashboard'&&isAdmin&&<><Text style={styles.title}>Admin Dashboard</Text><View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'}}>{[['Total Orders',orders.length],['New Orders',orders.filter(o=>o.status==='New Order').length],['Delivered',stats.delivered],['Products',products.length],['Customers',new Set(orders.map(o=>o.phone)).size],['Orders Today',stats.today]].map(([k,v])=><View key={k} style={[styles.card,{width:'48%'}]}><Text style={styles.muted}>{k}</Text><Text style={{fontSize:24,fontWeight:'900',color:PURPLE}}>{v}</Text></View>)}</View><Text style={styles.title}>Orders overview</Text>{orders.length>0?<BarChart data={{labels:orders.slice(0,6).reverse().map((_,i)=>''+(i+1)),datasets:[{data:orders.slice(0,6).reverse().map(o=>Number(o.total))}]}} width={300} height={190} yAxisLabel="₦" chartConfig={{backgroundGradientFrom:'#fff',backgroundGradientTo:'#fff',decimalPlaces:0,color:()=>PURPLE,labelColor:()=>INK}}/>:<Text style={styles.muted}>Charts will populate as orders arrive.</Text>}<Text style={styles.title}>Order volume</Text><LineChart data={{labels:['New','Out','Done'],datasets:[{data:[orders.filter(o=>o.status==='New Order').length,orders.filter(o=>o.status==='Out for Delivery').length,stats.delivered]}]}} width={300} height={180} chartConfig={{backgroundGradientFrom:'#fff',backgroundGradientTo:'#fff',color:()=>GOLD,labelColor:()=>INK}}/><Button title="REFRESH DATA" onPress={loadAll}/><Button title="LOG OUT" onPress={signOut} secondary/></>}
 {page==='Products'&&isAdmin&&<><Text style={styles.title}>Manage Products</Text>{products.map(p=><View key={p.id} style={styles.card}><Text style={{fontWeight:'800',color:PURPLE}}>{p.name} · {money(p.price)}</Text><Text style={styles.muted}>Stock {p.stock} · {p.category}</Text><Button title="EDIT" onPress={()=>{setSelected(p);setProductForm({name:p.name,price:String(p.price),description:p.description||'',stock:String(p.stock),category:p.category});setPage('Add Product')}}/><Button title="DELETE" secondary onPress={()=>deleteProduct(p.id)}/></View>)}</>}
 {page==='Add Product'&&isAdmin&&<><Text style={styles.title}>{selected?'Edit Product':'Add New Product'}</Text>{[['name','Product Name'],['price','Price in Naira'],['description','Description'],['stock','Quantity in Stock'],['category','Category (Fashion, Electronics, Beauty, Food, Home)']].map(([k,p])=><Field key={k} value={productForm[k]} onChangeText={v=>setProductForm(f=>({...f,[k]:v}))} placeholder={p} keyboardType={k==='price'||k==='stock'?'numeric':'default'} multiline={k==='description'}/>)}{photo&&<Image source={{uri:photo}} style={{width:130,height:130,borderRadius:10}}/>}<Button title="UPLOAD PHOTO FROM PHONE" onPress={uploadPhoto}/><Button title={busy?'SAVING…':'SAVE PRODUCT'} onPress={saveProduct}/></>}
 {page==='Orders'&&isAdmin&&<><Text style={styles.title}>All Orders</Text>{orders.map(o=><View key={o.id} style={styles.card}><Text style={{fontWeight:'900',color:PURPLE}}>{o.buyer_name} · {money(o.total)}</Text><Text style={styles.text}>{o.phone}</Text><Text style={styles.text}>{o.address}, {o.city}</Text><Text style={styles.text}>Status: {o.status}</Text>{(o.order_items||[]).map(i=><Text key={i.id} style={styles.muted}>{i.quantity} × {i.product_name}</Text>)}<Button title="MARK OUT FOR DELIVERY" onPress={()=>updateStatus(o,'Out for Delivery')}/><Button title="MARK DELIVERED" onPress={()=>updateStatus(o,'Delivered')} secondary/></View>)}</>}
 </ScrollView></KeyboardAvoidingView></View>
}
