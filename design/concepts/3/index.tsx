import React from 'react';
import {View,Text,Pressable} from 'react-native';
import {S,Shell,useTable,venues,times,Footer} from '../../shared';
export default function Schedule(){
 const t=useTable();
 return <Shell bg="#100e21"><View style={[S.block,{marginVertical:16}]}><Text style={S.label}>RIVER NORTH    /    DEMO</Text>
 <Text style={[S.title,{fontSize:43}]}>Tonight</Text></View>
 {venues.map((n,i)=><View key={n} style={{borderTopWidth:1,borderColor:'#494366',backgroundColor:t.v===i?'#272246':'transparent'}}>
 <Pressable style={[S.row,{padding:20}]} onPress={()=>t.choose(i)}><Text style={{fontFamily:'Menlo',fontWeight:'700',fontSize:16,color:'#c2b1ff'}}>{times[i]}</Text>
 <View style={{width:'58%',gap:6}}><Text style={[S.title,{fontSize:22}]}>{n}</Text><Text style={S.label}>{t.v===i&&t.stage===3?'Full':'1 seat left'}</Text></View><Text style={S.label}>{t.v===i?'−':'+'}</Text></Pressable>
 {t.v===i&&<Footer t={t} color="#b7a0ff"/>}</View>)}</Shell>
}
