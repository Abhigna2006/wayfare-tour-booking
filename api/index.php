<?php
header('Content-Type: application/json');
header('Cache-Control: no-store');
function respond($data, $status=200) {
    http_response_code($status);
    echo json_encode($data);
    exit;
}
function fail($msg,$status=422) { respond(['error'=>$msg],$status); }
function query($sql,...$args) {
    global $db;
    $q=$db->prepare($sql);
    $q->execute($args);
    return $q;
}
function number($v,$max=1000000) {
    if (!is_int($v) || $v<1 || $v>$max) fail('Enter a valid positive whole number.');
    return $v;
}
function field($key,$max=80) {
    global $body;
    $v=$body[$key]??null;
    if (!is_string($v) || !trim($v) || strlen($v)>$max) fail("Invalid $key");
    return trim($v);
}
function url64($raw) {return rtrim(strtr(base64_encode($raw),'+/','-_'),'=');}
function signature($data) {
    $key=getenv('JWT_SECRET');
    if(strlen($key)<32) throw new Exception('Missing secret');
    return url64(hash_hmac('sha256',$data,$key,true));
}
function account() {
    $auth=$_SERVER['HTTP_AUTHORIZATION']??'';
    if(!preg_match('/^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/D',$auth,$m)
       || $m[1]!==JWT_HEADER || !hash_equals(signature("$m[1].$m[2]"),$m[3])) fail('Sign in first.',401);
    $claims=json_decode(base64_decode(strtr($m[2],'-_','+/')),true);
    if(($claims['exp']??0)<=time()) fail('Session expired. Sign in again.',401);
    return query('SELECT id,email,role FROM users WHERE id=?',$claims['sub'])->fetch() ?: fail('Unknown account',401);
}
define('JWT_HEADER',url64('{"alg":"HS256","typ":"JWT"}'));
try {
    $db=new PDO(getenv('DSN')?:'mysql:host=db;dbname=wayfare;charset=utf8mb4','wayfare',getenv('DB_PASSWORD'),
        [PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    $db->exec("SET time_zone='+05:30'");
    $resource=$_GET['r']??'';
    $id=filter_var($_GET['id']??0,FILTER_VALIDATE_INT)?:0;
    $method=$_SERVER['REQUEST_METHOD'];
    $body=json_decode(file_get_contents('php://input'),true)?:[];
    if($method==='POST' && in_array($resource,['login','register'],true)){
        $email=strtolower(field('email',160));
        $pass=$body['password']??null;
        if(!filter_var($email,FILTER_VALIDATE_EMAIL)||!is_string($pass)||strlen($pass)<8||strlen($pass)>72||str_contains($pass,"\0")) fail('Use a valid email and 8–72 byte password.');
        if($resource==='register') query('INSERT INTO users(email,password_hash) VALUES (?,?)',$email,password_hash($pass,PASSWORD_DEFAULT));
        $u=query('SELECT * FROM users WHERE email=?',$email)->fetch();
        if(!$u||!password_verify($pass,$u['password_hash'])) fail('Incorrect email or password.',401);
        $data=JWT_HEADER.'.'.url64(json_encode(['sub'=>$u['id'],'exp'=>time()+7200]));
        respond(['token'=>$data.'.'.signature($data),'email'=>$email,'role'=>$u['role']]);
    }
    if(!in_array($resource,['tours','departures','bookings'],true)) fail('Unknown route',404);
    if($method==='GET'){
        if($resource==='tours') respond(query('SELECT * FROM tours ORDER BY id')->fetchAll());
        if($resource==='departures') respond(query('SELECT d.*,capacity-(SELECT COALESCE(SUM(seats),0) FROM bookings WHERE departure_id=d.id) AS available FROM departures d WHERE starts>=CURRENT_DATE ORDER BY starts')->fetchAll());
        $u=account();
        respond(query('SELECT b.*,t.title,d.starts,u.email,COALESCE(cm.method,\'arrival\') AS payment_method FROM bookings b LEFT JOIN checkout_methods cm ON cm.booking_id=b.id JOIN departures d ON d.id=b.departure_id JOIN tours t ON t.id=d.tour_id JOIN users u ON u.id=b.user_id WHERE b.user_id=? OR ?=1 ORDER BY b.id DESC',$u['id'],(int)($u['role']==='admin'))->fetchAll());
    }
    $u=account();
    if($resource!=='bookings' && $u['role']!=='admin') fail('Admin access required',403);
    if($method!=='POST') number($id,PHP_INT_MAX);
    $db->beginTransaction();
    if($resource==='bookings'){
        if($method!=='POST'){
            $old=query('SELECT * FROM bookings WHERE id=? FOR UPDATE',$id)->fetch();
            if(!$old || ($old['user_id']!==$u['id'] && $u['role']!=='admin')) fail('Booking unavailable',404);
            $dep=$old['departure_id'];
        } else $dep=number($body['departure_id']??null);
        // All changes to this departure serialize on its row before the first snapshot read.
        $d=query('SELECT d.capacity,t.price FROM departures d JOIN tours t ON t.id=d.tour_id WHERE d.id=? AND starts>=CURRENT_DATE FOR UPDATE',$dep)->fetch();
        if(!$d) fail('Departure unavailable',409);
        if($method==='DELETE') query('DELETE FROM bookings WHERE id=?',$id);
        else {
            $seats=number($body['seats']??null,500);
            $used=query('SELECT COALESCE(SUM(seats),0) FROM bookings WHERE departure_id=? AND id<>?',$dep,$old['id']??0)->fetchColumn();
            if($used+$seats>$d['capacity']) fail('Too few seats remaining. Refresh availability.',409);
            if($method==='POST') {
                $payment=$body['payment_method']??'arrival';
                if(!in_array($payment,['arrival','upi','card'],true)) fail('Invalid payment method.');
                if(isset($body['expected_rate']) && $body['expected_rate']!==(int)$d['price']) fail('Price changed. Review the new total and try again.',409);
                query('INSERT INTO bookings(user_id,departure_id,seats,rate) VALUES (?,?,?,?)',$u['id'],$dep,$seats,$d['price']);
                $bookingId=(int)$db->lastInsertId();
                if($payment!=='arrival') query('INSERT INTO checkout_methods(booking_id,method) VALUES (?,?)',$bookingId,$payment);
            }
            elseif($method==='PUT') query('UPDATE bookings SET seats=? WHERE id=?',$seats,$id);
            else fail('Unsupported method',405);
        }
    } elseif($method==='DELETE'){
        if(!query("DELETE FROM $resource WHERE id=?",$id)->rowCount()) fail('Record missing',404);
    } else {
        if($resource==='tours'){
            $set='title=?,region=?,days=?,price=?';
            $args=[field('title',100),field('region'),number($body['days']??null,365),number($body['price']??null)];
        } else {
            $set='tour_id=?,starts=?,capacity=?';
            $date=field('starts',10);
            if(!preg_match('/^\d{4}-\d\d-\d\d$/D',$date)||date('Y-m-d',strtotime($date))!==$date||$date<query('SELECT CURRENT_DATE')->fetchColumn()) fail('Choose today or a future date.');
            $args=[number($body['tour_id']??null),$date,number($body['capacity']??null,500)];
        }
        if($method==='POST') query("INSERT INTO $resource SET $set",...$args);
        elseif($method==='PUT'){
            $row=query("SELECT * FROM $resource WHERE id=? FOR UPDATE",$id)->fetch();
            if(!$row) fail('Record missing',404);
            if($resource==='departures'){
                $used=query('SELECT SUM(seats) FROM bookings WHERE departure_id=?',$id)->fetchColumn();
                if($used && ($used>$args[2]||$row['starts']!==$date||$row['tour_id']!==$args[0])) fail('Existing bookings prevent this change.',409);
            }
            $args[]=$id;
            query("UPDATE $resource SET $set WHERE id=?",...$args);
        } else fail('Unsupported method',405);
    }
    if($method==='POST') $id=$bookingId??(int)$db->lastInsertId();
    $db->commit();
    respond(['id'=>$id],$method==='POST'?201:200);
} catch(Throwable $e){
    if(isset($db)&&$db->inTransaction()) $db->rollBack();
    if($e->getCode()==='23000') fail('Duplicate entry or linked record. Check your details.',409);
    error_log($e->getMessage());
    fail('Server error',500);
}
