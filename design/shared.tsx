import React,{useState} from 'react';
import {Text,Pressable,View,StyleSheet,ScrollView,StatusBar} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
export const venues=['Lantern Games','The Dice Loft','West End Cards'];
export const times=['6:30 PM','7:00 PM','8:15 PM'];
export const places=['24 Market St','17 River Ave','9 Park Lane'];
export const people=['Mira','Jules','Kai'];
export function useTable(){
 const [v,choose]=useState(0), [stage,set]=useState(0),[list,toggle]=useState(false),[safe,safety]=useState(false);
 return {v,choose:(n:number)=>{choose(n);set(0)},stage,set,list,toggle,safe,safety};
}
export type Table=ReturnType<typeof useTable>;
export const S=StyleSheet.create({title:{fontSize:30,color:'white',fontWeight:'800',letterSpacing:-1},label:{color:'#c0c5dc',fontSize:15},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},btn:{padding:16,alignItems:'center',borderRadius:14},block:{padding:20,gap:14}});
export function Shell({children,bg}:{children:React.ReactNode,bg:string}){return <SafeAreaProvider><StatusBar barStyle="light-content"/><SafeAreaView style={{backgroundColor:bg,flex:1}}><ScrollView>{children}</ScrollView></SafeAreaView></SafeAreaProvider>}
export function Footer({t,color}:{t:Table,color:string}){
 return <View style={S.block}>
 <Text style={S.label}>{places[t.v]}   ·   Bracket 2   ·   Social</Text>
 <Text style={{color:'white',fontSize:17}}>Mira    ·    Jules    ·    Kai    ·    {['Open','Open','Held','You'][t.stage]}</Text>
 {t.stage>0&&<Pressable onPress={()=>t.safety(!t.safe)} style={{paddingVertical:14}}><Text style={S.label}>{t.safe?'Block host    ·    Report pod    ·    Hide':'Table safety'}</Text></Pressable>}
 <Pressable style={[S.btn,{backgroundColor:color}]} onPress={()=>t.set((t.stage+1)%4)}><Text style={{fontSize:17,fontWeight:'700'}}>{['View table','Request seat','Confirm seat','All four confirmed · Leave'][t.stage]}</Text></Pressable>
 </View>
}
