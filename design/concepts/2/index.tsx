import React from 'react';
import {View,Text,Pressable} from 'react-native';
import {S,Shell,useTable,venues,times,Footer,people} from '../../shared';
export default function Marquee(){
 const t=useTable();
 return <Shell bg="#201418"><View style={[S.block,{alignItems:'center',gap:24}]}>
 <Text style={[S.label,{letterSpacing:3,marginTop:18}]}>TONIGHT  /  DEMO</Text>
 <Text style={{fontFamily:'Georgia',fontSize:39,color:'#fff0db',textAlign:'center'}}>{venues[t.v]}</Text>
 <View style={{height:238,width:238,marginVertical:15,backgroundColor:'#562527',borderWidth:6,borderColor:'#833f35',borderRadius:120,justifyContent:'center',alignItems:'center'}}>
 <Text style={{fontFamily:'Georgia',fontSize:32,color:'#ffb292'}}>{times[t.v]}</Text>
 {[...people,t.stage===3?'You':'+'].map((p,i)=><View key={p} style={{position:'absolute',left:85+112*Math.sin(i*Math.PI/2),top:85+112*Math.cos(i*Math.PI/2),backgroundColor:i===3?'#ff926c':'#ffe3c8',borderRadius:30,width:58,height:58,justifyContent:'center',alignItems:'center'}}><Text style={{fontWeight:'700'}}>{p}</Text></View>)}</View>
 <Pressable style={{padding:14}} onPress={()=>t.choose((t.v+1)%3)}><Text style={S.label}>Next table    →</Text></Pressable></View>
 <Footer t={t} color="#ff9869"/></Shell>
}
