import React from 'react';
import {View,Text,Pressable} from 'react-native';
import {S,Shell,useTable,venues,times,Footer} from '../../shared';
import CityMap from '../../../src/ui/CityMap';
export default function Atlas(){
 const t=useTable();
 return <Shell bg="#101522"><View style={S.block}><View style={S.row}>
 <Text style={S.title}>Find a pod</Text><Pressable style={{padding:12}} onPress={()=>t.toggle(!t.list)}><Text style={{color:'#69efcc'}}>{t.list?'Map':'List'}</Text></Pressable></View>
 <Text style={S.label}>River North   ·   Tonight   ·   Demo</Text></View>
 {t.list?venues.map((n,i)=><Pressable key={n} style={S.block} onPress={()=>{t.choose(i);t.toggle(false)}}><Text style={S.label}>{n}   ·   {times[i]}</Text></Pressable>):<CityMap selected={t.v} onSelect={t.choose} height={320}/>}
 <View style={{paddingHorizontal:20,paddingTop:22,gap:10}}><Text style={{color:'#69efcc',fontWeight:'700'}}>Tonight    ·    {times[t.v]}</Text><Text style={S.title}>{venues[t.v]}</Text></View>
 <Footer t={t} color="#69efcc"/></Shell>
}
