# CampusHub notice board

React frontend for the .NET college-management API. The notice board supports
campus-wide, student, and faculty audiences; optional expiration dates; and up
to three pinned notices.

## Run locally

Start the API in one terminal:

```powershell
cd B:\campusHub\collegeManagment.Api
dotnet run
```

Start the React app in another terminal:

```powershell
cd B:\campusHub\collegeManagment.Web
npm install
npm run dev
```

The frontend uses `http://localhost:5262` for the API by default. Set
`VITE_API_BASE_URL` if the API is running at a different address. Notice data
is stored by the API in `collegeManagment.Api\App_Data\notices.json`.

The API hides expired notices from the default list and validates title/body
lengths, audience, expiration dates, and the three-pinned-notice limit.
