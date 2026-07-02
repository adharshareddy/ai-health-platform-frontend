import { useState } from "react"

function Dashboard() {

const [page,setPage]=useState("dashboard")

return (

<div className="min-h-screen flex bg-slate-100">

{/* Sidebar */}

<div className="w-[280px] bg-blue-900 text-white p-8">

<h1 className="text-4xl font-bold mb-12">

🩺 AI Health

</h1>

<div className="space-y-5">

<button
onClick={()=>setPage("dashboard")}
className="
w-full
text-left
p-4
rounded-xl
hover:bg-blue-700
"
>

🏠 Dashboard

</button>


<button
onClick={()=>setPage("reports")}
className="
w-full
text-left
p-4
rounded-xl
hover:bg-blue-700
"
>

📄 Reports

</button>


<button
onClick={()=>setPage("timeline")}
className="
w-full
text-left
p-4
rounded-xl
hover:bg-blue-700
"
>

📈 Timeline

</button>

</div>

</div>



{/* Main */}

<div className="flex-1 p-10">

{

page==="dashboard"

&&

<>

<h1 className="text-6xl font-bold text-blue-900">

Dashboard

</h1>

<p className="mt-3 text-gray-500">

AI Health Intelligence Platform

</p>


<div
className="
grid
grid-cols-3
gap-8
mt-10
"
>

<div className="bg-white p-10 rounded-3xl shadow">

<h2 className="text-gray-500">

Reports

</h2>

<p className="text-5xl font-bold mt-5">

12

</p>

</div>


<div className="bg-white p-10 rounded-3xl shadow">

<h2 className="text-gray-500">

Health Score

</h2>

<p className="text-5xl font-bold text-green-600 mt-5">

89

</p>

</div>


<div className="bg-white p-10 rounded-3xl shadow">

<h2 className="text-gray-500">

Risk Alerts

</h2>

<p className="text-5xl font-bold text-red-600 mt-5">

2

</p>

</div>

</div>

</>

}



{

page==="reports"

&&

<>

<h1 className="text-5xl font-bold text-blue-900">

Upload Medical Report

</h1>

<div
className="
mt-10
bg-white
rounded-3xl
p-20
shadow
text-center
border-2
border-dashed
border-blue-400
"
>

<div className="text-7xl">

📄

</div>

<h2 className="text-3xl mt-5">

Choose PDF / Image

</h2>

<input
type="file"
className="mt-8"
/>

</div>

</>

}



{

page==="timeline"

&&

<>

<h1 className="text-5xl font-bold text-blue-900">

Health Timeline

</h1>

<div
className="
bg-white
rounded-3xl
shadow
p-10
mt-10
space-y-5
"
>

<div>

2023 → 110

</div>

<div>

2024 → 130

</div>

<div className="text-red-600">

2025 → 155

</div>

</div>

</>

}

</div>

</div>

)

}

export default Dashboard