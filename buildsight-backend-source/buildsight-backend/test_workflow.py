from pathlib import Path
import os
from tempfile import TemporaryDirectory
from fastapi.testclient import TestClient
from scripts.test_room_pair import generate
import pytest


@pytest.fixture(scope="module")
def api():
    with TemporaryDirectory() as d, pytest.MonkeyPatch.context() as env:
        env.setenv("BUILDSIGHT_DATA_DIR", d)
        env.delenv("DATABASE_URL", raising=False)
        env.delenv("BUILDSIGHT_SCREENING_PERCENT", raising=False)
        from app.main import app, engine
        with TestClient(app) as client:
            yield client
        engine.dispose()


def test_workflow(api, tmp_path, monkeypatch):
    assert api.get('/health').status_code == 200
    for origin in ('https://localhost','http://localhost:5173'):
        assert api.options('/buildings',headers={'Origin':origin,'Access-Control-Request-Method':'POST'}).status_code == 200
    assert api.get('/buildings').json() == []
    b = api.post('/buildings',json={'name':'Fixture'}).json()['id']
    url = f'/buildings/{b}'
    assert api.get(url).json()['name']=='Fixture'
    scans = url+'/scans'
    assert api.post(scans,files={'file':('bad.txt',b'abc')}).status_code==400
    assert api.post(scans,files={'file':('bad.ply',b'')}).status_code==400
    moved = generate(tmp_path)
    ids=[]
    for name in ['before.ply','after.ply']:
        data=(tmp_path/name).read_bytes()
        r=api.post(scans,files={'file':(name,data)})
        assert r.status_code==201
        uid=r.json()['id']
        ids.append(uid)
        assert api.get(f'/scans/{uid}').json()==r.json()
        assert api.get(r.json()['download_url']).content==data
    assert len(api.get(scans).json())==2
    path=f'/scans/{ids[0]}/analysis'
    assert api.post(path,json={'voxel_size_m':0}).status_code==422
    single=api.post(path,json={'reference_dimensions_m':{'x':5,'y':4,'z':3}}).json()
    print('Analysis',single)
    assert single['dominant_plane']['inliers']>5000
    assert all(abs(v['difference_mm'])<20 for v in single['reference'].values())
    params={'baseline_scan_id':ids[0],'comparison_scan_id':ids[0],'deviation_threshold_m':.02,'max_visualization_points':0}
    assert api.post(url+'/inspections',json=params).status_code==400
    params['comparison_scan_id']=ids[1]
    other=api.post('/buildings',json={'name':'Different'}).json()['id']
    assert api.post(f'/buildings/{other}/inspections',json=params).status_code==400
    res=api.post(url+'/inspections',json=params)
    assert res.status_code==201, res.text
    row=res.json()
    result=row['result']
    dev=result['deviation']
    print('Moved',moved,'registration',result['registration'],'deviation',dev)
    assert result['registration']['fitness']>.95
    assert .024 < dev['max_m'] < .08 and .005 < dev['changed_point_fraction'] < .08
    assert result['visualization']['flagged_points']==[]
    assert result['screening_classification'] == 'Moderate' and result['recommendation']
    assert api.get('/inspections').json()[0]['id']==row['id']
    assert api.get('/inspections',params={'building_id':other}).json()==[]
    u='/inspections/'+str(row['id'])
    assert api.get(u).json()==row
    report=api.get(u+'/report')
    assert 'attachment' in report.headers['content-disposition']
    assert str(dev['changed_point_count']) in report.text
    from app.analysis import screen
    assert "Screening: Moderate" in report.text
    assert [screen(x)["screening_classification"] for x in (0,.01,.05,.15)]==["Low","Moderate","High","Very high"]
    monkeypatch.setenv("BUILDSIGHT_SCREENING_PERCENT", "")
    assert screen(.3)["screening_classification"] is None
    monkeypatch.setenv('BUILDSIGHT_SCREENING_PERCENT','10,20,30')
    assert [screen(x)['screening_classification'] for x in (0,.1,.2,.3)]==['Low','Moderate','High','Very high']