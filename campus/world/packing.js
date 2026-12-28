// Format FC02: reversible prediction and byte planes before deflate.
// Positions stay in the exact unsigned 16-bit coordinates of the Blender export.
export const packedHeader=[70,67,48,50]
export function transformWorld(data, unpack=false){
  const source=new DataView(data.buffer,data.byteOffset,data.byteLength)
  const result=new Uint8Array(data.length)
  const target=new DataView(result.buffer)
  let offset=4+source.getUint32(0,true)
  if(offset>data.length)throw Error('校园索引不完整')
  const meta=JSON.parse(new TextDecoder().decode(data.subarray(4,offset)))
  result.set(data.subarray(0,offset))
  function planes(items,channels,bytes){
    const total=items*channels*bytes
    if(offset+total>data.length)throw Error('校园几何数据不完整')
    for(let axis=0;axis<channels;axis++){
      let previous=0
      const first=offset+axis*items*bytes
      for(let j=0,at=offset+axis*bytes;j<items;j++,at+=channels*bytes){
        if(unpack){
          let code=data[first+j]+(data[first+items+j]<<8)
          if(bytes===4)code|=data[first+items*2+j]<<16|data[first+items*3+j]<<24
          previous=(previous+((code>>>1)^-(code&1)))|0
          if(bytes===2)target.setUint16(at,previous,true)
          else target.setUint32(at,previous,true)
        }else{
          const cur=bytes===2?source.getUint16(at,true):source.getUint32(at,true)
          const d=bytes===2?((cur-previous)<<16)>>16:(cur-previous)|0
          previous=cur
          const code=(d<<1)^(d>>31)
          result[first+j]=code;result[first+items+j]=code>>>8
          if(bytes===4){result[first+items*2+j]=code>>>16;result[first+items*3+j]=code>>>24}
        }
      }
    }
    offset+=total
  }
  for(const [,n,t,,,uv] of meta.groups){
    planes(n,3,2)
    planes(t,3,n<65536?2:4)
    const extra=2*t+(uv?6*t:0)
    result.set(data.subarray(offset,offset+extra),offset)
    offset+=extra
  }
  if(offset!==data.length)throw Error('校园数据长度不符')
  return result
}
